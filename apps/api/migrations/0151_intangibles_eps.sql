-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0151 · THE INTANGIBLE ASSETS + THE SHARE REGISTER (L1-22 +
-- R-05 — the v3.1/CR-46 + v3.2/CR-50 scope additions): the INTANGIBLE
-- class on the PHASE-026 register — the class family on
-- asset_categories (TANGIBLE | INTANGIBLE with the amortization-
-- replaces-depreciation law for the class) + the finite/indefinite-life
-- flag (indefinite = NO amortization, impairment-tested only) + the
-- impairment interface STUB (the PHASE-066 L2-13 landing's write path;
-- the impairment TESTING itself NOT this phase's scope) + the equity
-- share movements register the IAS 33 EPS computation reads
-- (tenant-entered with source evidence — REQUIRES_VERIFICATION honored:
-- the share data is tenant data, never a seed).
--
--   §1 asset_categories: the additive class family — `asset_class`
--     (TANGIBLE default | INTANGIBLE) + `indefinite_life` (only the
--     INTANGIBLE class may carry it; indefinite = no amortization, the
--     runs skip the class, impairment-tested only).
--   §2 asset_impairments: the interface stub — the register rows (the
--     carrying amount + the recoverable amount + the impairment loss)
--     with the DRAFT/POSTED ladder's DRAFT-only surface this phase
--     (the posting + the testing land at PHASE-066 — the interface
--     declared, the write path delivered).
--   §3 equity_share_movements: the share register — the movement kinds
--     (ISSUE | BUYBACK | CONVERSION | OTHER) with the signed quantity
--     (+issue −buyback) + the consideration + the source-evidence
--     reference; the weighted-average computation reads this register
--     (the IAS 33 basic EPS) with the diluted layer consumed from the
--     convertible/equity-instrument registers where they exist (the
--     PHASE-067 instruments interface — computed when present, cleanly
--     omitted when not).
--
--   THE D-02 DISCLOSURE: the chain 150 → 151 · ENTITY_CATALOG 398 → 400
--   (TWO new tables + ONE additive column family this slot) · the drift
--   380 unchanged (the keys land in 0152) · ROUTE_PERMISSIONS 1,333
--   unchanged.
--
--   Ledger-free by design (red line §6.3): the share register is
--   evidence data (the EPS is a statement computation, never a posting);
--   the impairment stub records, the 066 landing posts. The
--   tax-amortization profiles feed the provision runs exactly as F-10
--   does for tangibles (the consumed-from law — the fixed-asset
--   surfaces, never re-implemented here).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The INTANGIBLE class family on asset_categories (L1-22 — the
--    additive column family, the 0108 precedent).
--> statement-breakpoint
ALTER TABLE "asset_categories"
  ADD COLUMN IF NOT EXISTS "asset_class" text NOT NULL DEFAULT 'TANGIBLE';
--> statement-breakpoint
ALTER TABLE "asset_categories"
  ADD COLUMN IF NOT EXISTS "indefinite_life" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_asset_categories_class'
  ) THEN
    EXECUTE 'ALTER TABLE "asset_categories" ADD CONSTRAINT ck_asset_categories_class
      CHECK ("asset_class" IN (''TANGIBLE'', ''INTANGIBLE''))';
  END IF;
END $$;
--> statement-breakpoint
-- THE INDEFINITE-LIFE LAW: only the INTANGIBLE class may carry it (a
-- tangible asset is always finite-life).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_asset_categories_indefinite_class'
  ) THEN
    EXECUTE 'ALTER TABLE "asset_categories" ADD CONSTRAINT ck_asset_categories_indefinite_class
      CHECK (NOT "indefinite_life" OR "asset_class" = ''INTANGIBLE'')';
  END IF;
END $$;
--> statement-breakpoint
COMMENT ON COLUMN "asset_categories"."asset_class" IS
  'PHASE-054 (W-67, L1-22): the asset class — TANGIBLE | INTANGIBLE; the INTANGIBLE class amortizes (the depreciation machinery''s own runs, re-labeled per the class) and may carry the indefinite-life flag';

--> statement-breakpoint
COMMENT ON COLUMN "asset_categories"."indefinite_life" IS
  'PHASE-054 (W-67, L1-22): the finite/indefinite-life flag — indefinite = NO amortization (the runs skip the class''s members), impairment-tested only';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The impairment interface stub (L1-22 — the PHASE-066 L2-13 landing).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "asset_impairments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "impairment_no" text NOT NULL,
  "asset_id" uuid NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  -- THE TEST'S OWN MEASURES (the register's evidence rows: the carrying
  -- amount at the test date + the recoverable amount + the derived loss).
  "carrying_amount" numeric(19,4) NOT NULL,
  "recoverable_amount" numeric(19,4) NOT NULL,
  "impairment_amount" numeric(19,4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  -- THE INTERFACE STUB'S LADDER: DRAFT only this phase (the POSTED hop +
  -- the impairment testing land at PHASE-066 — the interface declared,
  -- the write path delivered).
  "status" text NOT NULL DEFAULT 'DRAFT',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_asset_impairments PRIMARY KEY ("id"),
  CONSTRAINT uq_asset_impairments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_asset_impairments_tenant_no UNIQUE ("tenant_id", "impairment_no"),
  CONSTRAINT ck_asset_impairments_status
    CHECK ("status" IN ('DRAFT', 'POSTED')),
  -- THE IMPAIRMENT ARITHMETIC (the loss is exactly the excess — the
  -- evidence row's own shape; a recoverable above carrying is not an
  -- impairment row).
  CONSTRAINT ck_asset_impairments_arithmetic
    CHECK (
      "carrying_amount" >= 0
      AND "recoverable_amount" >= 0
      AND "impairment_amount" = GREATEST("carrying_amount" - "recoverable_amount", 0)
    ),
  CONSTRAINT ck_asset_impairments_requires_loss
    CHECK ("impairment_amount" > 0),
  -- ONE LIVE TEST PER (asset, period): the register's own idempotence.
  CONSTRAINT uq_asset_impairments_tenant_asset_period
    UNIQUE ("tenant_id", "asset_id", "fiscal_period_id"),
  CONSTRAINT fk_asset_impairments_asset
    FOREIGN KEY ("asset_id", "tenant_id")
    REFERENCES "assets" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_asset_impairments_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_asset_impairments_no_shape
    CHECK ("impairment_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_asset_impairments_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_asset_impairments_tenant_status
  ON "asset_impairments" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The equity share movements (R-05 — the IAS 33 weighted-average
--    register, tenant-entered with source evidence).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "equity_share_movements" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "movement_no" text NOT NULL,
  "movement_date" date NOT NULL,
  "movement_kind" text NOT NULL,
  -- THE SIGNED QUANTITY (shares: +ISSUE −BUYBACK — the weighted-average
  -- computation's own read; numeric for fractional-share safety).
  "quantity" numeric(19,4) NOT NULL,
  -- THE CONSIDERATION (the movement's own monetary face — the issue
  -- proceeds / the buyback cost; the EPS note's own evidence).
  "consideration" numeric(19,4),
  "currency_code" varchar(3) NOT NULL,
  -- THE SOURCE EVIDENCE (the tenant's own reference — the share
  -- register's legal evidence; REQUIRES_VERIFICATION honored: the share
  -- data is tenant data, never a seed).
  "source_ref" text NOT NULL,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_equity_share_movements PRIMARY KEY ("id"),
  CONSTRAINT uq_equity_share_movements_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_equity_share_movements_tenant_no UNIQUE ("tenant_id", "movement_no"),
  CONSTRAINT ck_equity_share_movements_kind
    CHECK ("movement_kind" IN ('ISSUE', 'BUYBACK', 'CONVERSION', 'OTHER')),
  -- THE DIRECTION LAW (the signed quantity rides the kind — never a
  -- contradicting pair).
  CONSTRAINT ck_equity_share_movements_direction
    CHECK (
      ("movement_kind" = 'ISSUE' AND "quantity" > 0)
      OR ("movement_kind" = 'BUYBACK' AND "quantity" < 0)
      OR ("movement_kind" IN ('CONVERSION', 'OTHER') AND "quantity" <> 0)
    ),
  CONSTRAINT ck_equity_share_movements_consideration
    CHECK ("consideration" IS NULL OR "consideration" >= 0),
  CONSTRAINT ck_equity_share_movements_source_ref_shape
    CHECK (length("source_ref") BETWEEN 1 AND 200),
  CONSTRAINT ck_equity_share_movements_no_shape
    CHECK ("movement_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_equity_share_movements_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_equity_share_movements_tenant_date
  ON "equity_share_movements" ("tenant_id", "movement_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over both new tables.
--> statement-breakpoint
ALTER TABLE "asset_impairments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "asset_impairments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"asset_impairments"');
--> statement-breakpoint
ALTER TABLE "equity_share_movements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "equity_share_movements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"equity_share_movements"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['asset_impairments', 'equity_share_movements'] LOOP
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
-- 5. Grants — the evidence discipline (no DELETE on either table).
--> statement-breakpoint
REVOKE ALL ON "asset_impairments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "asset_impairments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "asset_impairments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "asset_impairments" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "equity_share_movements" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "equity_share_movements" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "equity_share_movements" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "equity_share_movements" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "asset_impairments" IS 'PHASE-054 (W-67, L1-22): the impairment interface stub — the register''s evidence rows with the test''s own measures; the posting + the testing land at PHASE-066 (L2-13) / واجهة اختبار الانخفاض: صفوف الدليل بمقاييس الاختبار، والترحيل والاختبار يأتيان في مرحلة 066';

--> statement-breakpoint
COMMENT ON TABLE "equity_share_movements" IS 'PHASE-054 (W-67, R-05/IAS 33): the equity share movements register — the tenant-entered movements with source evidence; the weighted-average shares computation''s own read (the basic EPS) / سجل حركات أسهم رأس المال: حركات يدوية بمستند مرجعي، وهي قراءة احتساب المتوسط المرجح لربحية السهم الأساسية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 151)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
