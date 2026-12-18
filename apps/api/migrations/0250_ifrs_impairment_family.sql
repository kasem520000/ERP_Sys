-- PHASE-066 (W-286 — T-01, CR-42, dated 2026-12-18) ·
-- migration 0250 · THE IFRS IMPAIRMENT-FAMILY SLOT (the master plan's
-- D-01 shape + D-02/D-03/D-07/D-15 floors; the 0236 table-migration
-- precedent): the THREE impairment-family tables + the ASSETS ADDITIVE
-- COLUMNS of the IFRS Advanced Compliance I family (CR-42 — CGUs +
-- impairment tests + goodwill; L2-03 IFRS 5 held-for-sale · L2-04 IAS
-- 40 investment property · L2-05 IFRS 3 goodwill measurement side ·
-- L2-13 IAS 36 impairment):
--
--   §1 cgus (TENANT-SCOPED, D-02/D-15 — the cash-generating-unit
--     register): the bilingual name pair + the status ladder + THE
--     APPROVAL GATE (approved_by + approved_at, the review-pair law:
--     both NULL or both present — arbitrary CGU splits distort
--     impairment, the phase doc §7's own mitigation; the ifrs.
--     impairment.approve authority rides the gate at the W-290
--     service, the append-only allocation history its own ledger).
--   §2 impairment_tests (TENANT-SCOPED, APPEND-ONLY — the D-03 fact
--     ledger law: a test row is a RESULT ROW, written once, never
--     edited): the test_type ladder (ASSET/CGU/GOODWILL) with the
--     exactly-one-target shape law (an ASSET test carries the asset
--     ref; a CGU/GOODWILL test carries the CGU ref), the IAS 36
--     indicator checklist (the standard's own criteria as the jsonb
--     framework), the recoverable-amount trio (FVCTS + VIU + the
--     higher-of result), the carrying amount, the loss/reversal
--     pair (the reversal capped by the W-290 service per BR-109),
--     and the result_rows jsonb (the CGU loss-allocation ladder —
--     goodwill first, then the other assets pro-rata, never below
--     their own recoverable amounts); INSERT + SELECT only
--     (corrections and re-tests are NEW rows, never edits — the
--     no-last-write-wins law).
--   §3 goodwill_records (TENANT-SCOPED, D-07 — the IFRS 3 goodwill
--     register): the CGU-allocated gross amount + the accumulated
--     impairment; EMPTY-CAPABLE BY DESIGN (the balances populate
--     only when 067 records business combinations — the annual test
--     runs over zero goodwill with an honest no-balances result,
--     never a fabricated opening balance); test-only, NO
--     amortization (the IFRS 3 law).
--   §4 THE ASSETS ADDITIVE COLUMNS (IFRS 5 + IAS 40, the 0108
--     frozen-substrate extension precedent — a column family on the
--     EXISTING 0037 asset register, never a parallel register): the
--     held-for-sale status + the criteria checklist + the costs to
--     sell + the remeasurement/classification stamps (the BR-112
--     reversal cap + the within-a-year clock ride the service, W-289)
--     + the investment-property class flag with the fair_value/cost
--     model election (the FV updates ride the 026 revaluation
--     machinery, never a second revaluation engine).
--
--   THE D-01 DISCLOSURE: the chain 249 → 250 · ENTITY_CATALOG 509 →
--   512 (THREE tables this slot; the phase's ELEVEN together: 504 →
--   515 — the assets additive columns extend an EXISTING row, never
--   a new catalog row) · TENANT_TABLES_REGISTRY 471 → 474 this slot
--   (→ 477 at the phase) · the permissions drift 483 UNCHANGED this
--   slot (the ELEVEN ifrs keys land in 0253 — the grants ALWAYS
--   last) · ROUTE_PERMISSIONS 1,822 UNCHANGED (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): the impairment loss/reversal
--   and the HFS write-down ride the EXISTING posting engine — the
--   goldens G-81/G-82's own shapes, landing at the W-296 writer.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. cgus (D-02/D-15 — the cash-generating-unit register with the
--    APPROVAL GATE: the review-pair law on approved_by/approved_at;
--    arbitrary CGU splits distort impairment, so definition changes
--    require the ifrs.impairment.approve authority at the service).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cgus" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "name" varchar(160) NOT NULL,
  "name_ar" varchar(160),
  "description" text,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "approved_by" uuid,
  "approved_at" timestamptz,
  CONSTRAINT pk_cgus PRIMARY KEY ("id"),
  CONSTRAINT uq_cgus_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_cgus_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_cgus_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  CONSTRAINT ck_cgus_approval_pair
    CHECK (("approved_by" IS NULL) = ("approved_at" IS NULL))
);

--> statement-breakpoint
-- The impairment board probe (the tenant's CGUs by status — the
-- annual-test workflow's own listing, W-290).
CREATE INDEX IF NOT EXISTS ix_cgus_tenant_status
  ON "cgus" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. impairment_tests (D-03 — THE APPEND-ONLY RESULT-ROW LEDGER: a test
--    row is a fact once written; the indicator checklist + the inputs +
--    the computed recoverable amount land together, corrections and
--    re-tests are NEW rows, never edits; INSERT + SELECT only).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "impairment_tests" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "test_type" varchar(20) NOT NULL,
  "asset_id" uuid,
  "cgu_id" uuid,
  "indicator_checklist" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "fvlcts_amount" numeric(19,4),
  "viu_amount" numeric(19,4),
  "recoverable_amount" numeric(19,4),
  "carrying_amount" numeric(19,4) NOT NULL,
  "impairment_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "reversal_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "result_rows" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_impairment_tests PRIMARY KEY ("id"),
  CONSTRAINT uq_impairment_tests_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_impairment_tests_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_impairment_tests_asset FOREIGN KEY ("asset_id", "tenant_id")
    REFERENCES "assets" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_impairment_tests_cgu FOREIGN KEY ("cgu_id", "tenant_id")
    REFERENCES "cgus" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_impairment_tests_type_values
    CHECK ("test_type" IN ('ASSET', 'CGU', 'GOODWILL')),
  CONSTRAINT ck_impairment_tests_exactly_one_target
    CHECK (
      ("test_type" = 'ASSET' AND "asset_id" IS NOT NULL AND "cgu_id" IS NULL)
      OR ("test_type" IN ('CGU', 'GOODWILL') AND "cgu_id" IS NOT NULL AND "asset_id" IS NULL)
    ),
  CONSTRAINT ck_impairment_tests_amounts_nonnegative
    CHECK (
      ("fvlcts_amount" IS NULL OR "fvlcts_amount" >= 0)
      AND ("viu_amount" IS NULL OR "viu_amount" >= 0)
      AND ("recoverable_amount" IS NULL OR "recoverable_amount" >= 0)
      AND "carrying_amount" >= 0
      AND "impairment_amount" >= 0
      AND "reversal_amount" >= 0
    ),
  CONSTRAINT ck_impairment_tests_status_values
    CHECK ("status" IN ('DRAFT', 'IN_PROGRESS', 'COMPLETED'))
);

--> statement-breakpoint
-- The impairment-summary fold probe (the tenant's tests by type +
-- status — the disclosure pack's impairment summary groups by these
-- axes, W-295; the OA-06 budget row: the CGU allocation view).
CREATE INDEX IF NOT EXISTS ix_impairment_tests_tenant_type_status
  ON "impairment_tests" ("tenant_id", "test_type", "status");

--> statement-breakpoint
-- The target probe (the asset's / the CGU's own test history — the
-- annual-test discipline's own walk).
CREATE INDEX IF NOT EXISTS ix_impairment_tests_tenant_target
  ON "impairment_tests" ("tenant_id", "asset_id", "cgu_id", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. goodwill_records (D-07 — the IFRS 3 goodwill register: the
--    CGU-allocated gross amount + the accumulated impairment;
--    EMPTY-CAPABLE BY DESIGN — the balances populate only when 067
--    records business combinations; test-only, NO amortization).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "goodwill_records" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "cgu_id" uuid NOT NULL,
  "description" text NOT NULL,
  "gross_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "accumulated_impairment" numeric(19,4) NOT NULL DEFAULT 0,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_goodwill_records PRIMARY KEY ("id"),
  CONSTRAINT uq_goodwill_records_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_goodwill_records_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_goodwill_records_cgu FOREIGN KEY ("cgu_id", "tenant_id")
    REFERENCES "cgus" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_goodwill_records_amounts_nonnegative
    CHECK ("gross_amount" >= 0 AND "accumulated_impairment" >= 0),
  CONSTRAINT ck_goodwill_records_impairment_cap
    CHECK ("accumulated_impairment" <= "gross_amount"),
  CONSTRAINT ck_goodwill_records_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED'))
);

--> statement-breakpoint
-- The CGU allocation probe (the unit's own goodwill rows — the
-- allocation history walk + the annual-test feed, W-290/W-291).
CREATE INDEX IF NOT EXISTS ix_goodwill_records_tenant_cgu
  ON "goodwill_records" ("tenant_id", "cgu_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE ASSETS ADDITIVE COLUMNS (IFRS 5 held-for-sale + IAS 40
--    investment property — the 0108 frozen-substrate extension family
--    precedent: ADDITIVE columns on the EXISTING 0037 asset register,
--    never a parallel register; the discontinued-operations split is
--    a statement-engine presentation extension over this status,
--    never a new source table [D-08]).
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "hfs_status" varchar(20);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "hfs_criteria" jsonb
  NOT NULL DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "hfs_costs_to_sell" numeric(19,4);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "hfs_classified_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "hfs_remeasured_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "is_investment_property" boolean
  NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "ip_model" varchar(20);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_assets_hfs_status_values'
  ) THEN
    ALTER TABLE "assets" ADD CONSTRAINT ck_assets_hfs_status_values
      CHECK ("hfs_status" IS NULL OR "hfs_status" IN ('HELD_FOR_SALE', 'WITHDRAWN'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_assets_hfs_costs_nonnegative'
  ) THEN
    ALTER TABLE "assets" ADD CONSTRAINT ck_assets_hfs_costs_nonnegative
      CHECK ("hfs_costs_to_sell" IS NULL OR "hfs_costs_to_sell" >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_assets_ip_model_values'
  ) THEN
    ALTER TABLE "assets" ADD CONSTRAINT ck_assets_ip_model_values
      CHECK ("ip_model" IS NULL OR "ip_model" IN ('fair_value', 'cost'));
  END IF;
END $$;

--> statement-breakpoint
-- The HFS board probe (the tenant's held-for-sale fleet — the IFRS 5
-- listing + the discontinued-operations presentation split's own
-- source, D-08).
CREATE INDEX IF NOT EXISTS ix_assets_tenant_hfs_status
  ON "assets" ("tenant_id", "hfs_status")
  WHERE "hfs_status" IS NOT NULL;

--> statement-breakpoint
-- The investment-property board probe (the tenant's IP fleet — the
-- IAS 40 disclosure pack's own source, W-295).
CREATE INDEX IF NOT EXISTS ix_assets_tenant_investment_property
  ON "assets" ("tenant_id")
  WHERE "is_investment_property";

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the D-02 tenant-plane law: the THREE new registers ride the
--    0200 §2 precedent verbatim (the assets extension inherits the
--    standing 0037 RLS — an additive column NEVER re-opens it).
--> statement-breakpoint
ALTER TABLE "cgus" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cgus" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"cgus"');
--> statement-breakpoint
ALTER TABLE "impairment_tests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "impairment_tests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"impairment_tests"');
--> statement-breakpoint
ALTER TABLE "goodwill_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "goodwill_records" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"goodwill_records"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'cgus',
    'impairment_tests',
    'goodwill_records'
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
-- 6. Grants — the standing house discipline (the 0233/0236 shape):
--    cgus + goodwill_records carry S/I/U (the registers with the
--    RETIRED terminals as UPDATEs, never deletes — the D-03 register
--    law); impairment_tests carries INSERT + SELECT ONLY (the
--    append-only result-row ledger — any UPDATE/DELETE is
--    grant-denied outright, the reward_credits/usage_events class);
--    the assets extension inherits the standing 0037 grants (the
--    additive columns ride the table's own S/I/U — nothing new to
--    grant); NO app-role DELETE anywhere; read to erp_readonly +
--    erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "cgus", "impairment_tests", "goodwill_records" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "cgus" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "impairment_tests" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "goodwill_records" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "cgus", "impairment_tests", "goodwill_records" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "cgus", "impairment_tests", "goodwill_records" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "cgus" IS 'PHASE-066 (W-286, T-01, D-02/D-15; CR-42): the cash-generating-unit register — the IAS 36 allocation anchor with the approval gate (approved_by ⇔ approved_at, the review-pair law: arbitrary CGU splits distort impairment, so definition changes require the ifrs.impairment.approve authority) / سجل وحدات توليد النقد: مرجع توزيع الإضمحلال مع بوابة الاعتماد — لا تغيير في تعريف الوحدة دون موافقة';
--> statement-breakpoint
COMMENT ON TABLE "impairment_tests" IS 'PHASE-066 (W-286, T-01, D-03; CR-42): the append-only impairment-test result ledger — the indicator checklist (the standard''s own criteria), the recoverable-amount trio (FVCTS vs VIU, the higher-of), the exactly-one-target shape law (an asset or a CGU, never both), and the CGU loss-allocation result rows (goodwill first, then pro-rata, never below a unit''s own recoverable amount); a test row is a fact, corrections are new rows / سجل نتائج اختبارات الإضمحلال الملحق فقط: قائمة المؤشرات والمبلغ القابل للاسترداد وتوزيع الخسارة على الوحدة — النتيجة حقيقة لا تعدل بل تعاد';
--> statement-breakpoint
COMMENT ON TABLE "goodwill_records" IS 'PHASE-066 (W-286, T-01, D-07; CR-42): the IFRS 3 goodwill register — the CGU-allocated gross amount + the accumulated impairment (capped at gross), EMPTY-CAPABLE BY DESIGN (the balances populate only when 067 records business combinations; the annual test over zero goodwill returns the honest no-balances result, never a fabricated opening balance); test-only, NO amortization / سجل الشهرة: مخصص لوحدة توليد النقد وفارغ بحكم التصميم حتى تسجيل مراحل 067 للاستحواذات — اختبار سنوي بلا أي استهلاك';
--> statement-breakpoint
COMMENT ON COLUMN "assets"."hfs_status" IS 'PHASE-066 (W-286, T-01; IFRS 5): the held-for-sale status — HELD_FOR_SALE when the criteria checklist is complete (sale-active + within a year), WITHDRAWN when they cease to be met (the re-classification out); NULL = never classified / حالة الاحتفظ للبيع: مصنّف عند اكتمال الشروط أو مسحوب عند زوالها';
--> statement-breakpoint
COMMENT ON COLUMN "assets"."is_investment_property" IS 'PHASE-066 (W-286, T-01; IAS 40): the investment-property class flag — the IAS 40 disclosure pack''s own source, riding the existing asset register (never a parallel register) / علامة العقار الاستثماري على سجل الأصول القائم';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 250)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
