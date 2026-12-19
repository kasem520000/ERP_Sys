-- PHASE-066 (W-291 — T-06, dated 2026-12-19) ·
-- migration 0257 · THE GOODWILL ANNUAL-TEST SCHEDULING + THE D-15
-- GOODWILL ALLOCATION LEDGER (the master plan's W-291 row; the 0250 §3
-- header's own promise: the goodwill register ships EMPTY-CAPABLE with
-- the balances populating only when 067 records business combinations
-- — the D-07 SEQUENCING LAW — so this slot delivers the SCHEDULING
-- machinery + the allocation history, never a fabricated opening
-- balance; the same atomic-writer law that landed the 0256 allocation
-- ledger at ITS writer wave):
--
--   §1 goodwill_cgu_allocations (TENANT-SCOPED, D-15 — the append-only
--     goodwill→CGU allocation history: the W-290 cgu_asset_allocations
--     pattern VERBATIM): one row per allocation WINDOW — goodwill_id +
--     cgu_id + effective_from + effective_to (NULL = the current
--     window) + the REQUIRED documented rationale + the allocated_by
--     actor. THE WINDOW MODEL: the register act inserts the row's
--     FIRST window (the row's own cgu_id is the current-membership
--     pointer, kept in step by the same ambient transaction); a
--     reallocation CLOSES the prior window (the guarded UPDATE sets
--     effective_to ONCE — WHERE effective_to IS NULL — the ledger's
--     single sanctioned mutation; every identity column [goodwill ·
--     cgu · from · reason · allocated_by] is written once at INSERT and
--     NEVER rewritten) + INSERTs the successor window; the history rows
--     are never deleted, never re-shaped (the movement-history
--     mitigation the phase doc §7 demands: arbitrary CGU splits
--     distort impairment, so every membership change carries its
--     trail). The one-open-window law is the partial unique index
--     (tenant, goodwill) WHERE effective_to IS NULL; the reallocation
--     act requires the ifrs.impairment.approve authority at the W-291
--     service (the definition-change gate — a CGU's membership IS its
--     definition, the goodwill row's unit is the impairment-relevant
--     fact). Grants S/I/U + NO app-role DELETE (the window close is
--     the sanctioned UPDATE; the register class, the 0256 family's
--     own).
--
--   §2 THE ANNUAL-TEST DUE-DATE REGISTER (0250 §3's own gap landing
--     with its writer wave): goodwill_records.next_annual_test_at
--     (date, NULL = the cadence not yet set — the EMPTY-CAPABLE
--     discipline: the column carries NO default date, the tenant's
--     own scheduling act sets it; the annual test over zero goodwill
--     completes with the honest no-balances result, never a
--     fabricated due date, never a fabricated opening balance — the
--     D-07 law). The due probe index (tenant, next_annual_test_at)
--     partial WHERE NOT NULL serves the sweep + the due register
--     view. NO amortization column ships anywhere — test-only, the
--     IFRS 3 law (the annual impairment test rides the STANDING
--     W-290 workflow: the GOODWILL test type through the engine's
--     own purpose pair; this register never posts, never amortizes).
--
--   THE JOURNAL SHAPES: NONE this slot — the goodwill register is
--   test-only (IFRS 3: no amortization; the accumulated_impairment
--   column is the READ-ONLY fold the W-290 impairment engine's own
--   postings move — the work order's READ/allocate letter, the 0250
--   cap CHECK the final belt). The W-296 goldens writer claims the
--   G-81/G-82 canon rows per D-09.
--
--   THE D-01 DISCLOSURE: the chain 256 → 257 · ENTITY_CATALOG 516 →
--   517 (ONE table this slot — the goodwill allocation ledger,
--   landing with its writer wave per the 0256 precedent;
--   TENANT_TABLES_REGISTRY 478 → 479) · the permissions drift 494
--   UNCHANGED (the ifrs.goodwill.manage key was seeded at 0253; this
--   wave binds its routes in the same increment — the reallocation +
--   retire acts ride the 0253-seeded ifrs.impairment.approve per the
--   D-15 membership-change law) · ROUTE_PERMISSIONS 1,859 → 1,871 at
--   THIS wave (the TWELVE routes, the dated note at the ledger).
--
--   The posting engine is NOT touched: the register posts NOTHING
--   (test-only, the D-04 monopoly untouched — the W-290 impairment
--   acts own every goodwill journal through the standing engine).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. goodwill_cgu_allocations (D-15 — the append-only goodwill→CGU
--    allocation history: the 0256 cgu_asset_allocations pattern
--    verbatim; one row per window; the window close is the single
--    sanctioned UPDATE [effective_to ONCE]; the identity facts never
--    rewritten; NO app-role DELETE).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "goodwill_cgu_allocations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "goodwill_id" uuid NOT NULL,
  "cgu_id" uuid NOT NULL,
  "effective_from" timestamptz NOT NULL DEFAULT now(),
  "effective_to" timestamptz,
  "reason" text NOT NULL,
  CONSTRAINT pk_goodwill_cgu_allocations PRIMARY KEY ("id"),
  CONSTRAINT uq_goodwill_cgu_allocations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_goodwill_cgu_allocations_goodwill FOREIGN KEY ("goodwill_id", "tenant_id")
    REFERENCES "goodwill_records" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_goodwill_cgu_allocations_cgu FOREIGN KEY ("cgu_id", "tenant_id")
    REFERENCES "cgus" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_goodwill_cgu_allocations_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT ck_goodwill_cgu_allocations_reason
    CHECK ("reason" IS NOT NULL AND length(btrim("reason")) > 0 AND length("reason") <= 2000)
);

--> statement-breakpoint
-- THE ONE-OPEN-WINDOW LAW: at most ONE current (effective_to IS NULL)
-- allocation row per (tenant, goodwill) — the current membership is a
-- function of the goodwill row, never a dispute between rows.
CREATE UNIQUE INDEX IF NOT EXISTS uq_goodwill_cgu_allocations_open_window
  ON "goodwill_cgu_allocations" ("tenant_id", "goodwill_id")
  WHERE "effective_to" IS NULL;

--> statement-breakpoint
-- The current-members probe (the unit's own live goodwill population —
-- the annual-test sweep reads THIS fold).
CREATE INDEX IF NOT EXISTS ix_goodwill_cgu_allocations_tenant_cgu_current
  ON "goodwill_cgu_allocations" ("tenant_id", "cgu_id")
  WHERE "effective_to" IS NULL;

--> statement-breakpoint
-- The goodwill row's own history walk (the movement history the D-15
-- mitigation demands — every membership change carries its trail).
CREATE INDEX IF NOT EXISTS ix_goodwill_cgu_allocations_tenant_goodwill
  ON "goodwill_cgu_allocations" ("tenant_id", "goodwill_id", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE ANNUAL-TEST DUE-DATE REGISTER (0250 §3's own gap — the due
--    date is the tenant's own scheduling act, NEVER a default: NULL =
--    the cadence not set, the honest unscheduled record; the sweep
--    completes over zero goodwill with the explicit no-balances
--    result — the D-07 law).
--> statement-breakpoint
ALTER TABLE "goodwill_records" ADD COLUMN IF NOT EXISTS "next_annual_test_at" date;

--> statement-breakpoint
-- The due probe (the sweep + the due register view — only the
-- scheduled rows).
CREATE INDEX IF NOT EXISTS ix_goodwill_records_tenant_annual_test
  ON "goodwill_records" ("tenant_id", "next_annual_test_at")
  WHERE "next_annual_test_at" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law (the 0256 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "goodwill_cgu_allocations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "goodwill_cgu_allocations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"goodwill_cgu_allocations"');
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'purge_path_delete' AND polrelid = '"goodwill_cgu_allocations"'::regclass) THEN
    EXECUTE 'CREATE POLICY purge_path_delete ON public.goodwill_cgu_allocations FOR DELETE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id())';
    EXECUTE 'CREATE POLICY purge_path_update ON public.goodwill_cgu_allocations FOR UPDATE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)';
  END IF;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. Grants — the 0256 allocation-ledger family: S/I/U (the window
--    close is the ledger's sanctioned UPDATE, the guarded service law
--    binds it to the effective_to column exactly once — the identity
--    facts are INSERT-only); NO app-role DELETE; read to erp_readonly +
--    erp_definer (the 0200 §3 shape). The goodwill_records column
--    addition rides the table's own standing S/I/U grant.
--> statement-breakpoint
REVOKE ALL ON "goodwill_cgu_allocations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "goodwill_cgu_allocations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "goodwill_cgu_allocations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "goodwill_cgu_allocations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "goodwill_cgu_allocations" IS 'PHASE-066 (W-291, T-06, D-15; CR-42): the append-only goodwill→CGU allocation history — one row per window (effective_from..effective_to, NULL to = the current membership) with the REQUIRED documented rationale on every membership change (arbitrary CGU splits distort impairment — the phase doc §7''s own mitigation); the window close is the ledger''s single sanctioned UPDATE, the identity facts are never rewritten, and the reallocation act requires the ifrs.impairment.approve authority at the W-291 service (a CGU''s membership IS its definition) / سجل توزيع الشهرة على وحدات توليد النقد: صف لكل فترة تخصيص بدليل موثق، والإغلاق هو التعديل الوحيد المسموح';

--> statement-breakpoint
COMMENT ON COLUMN "goodwill_records"."next_annual_test_at" IS 'PHASE-066 (W-291, T-06, D-07; CR-42): the annual impairment-test due date — the tenant''s own scheduling act sets the cadence (NULL = not yet scheduled, the honest unscheduled record; NEVER a default date); the annual test over zero goodwill completes with the explicit no-balances result (the register is EMPTY-CAPABLE — the balances populate only when 067 records business combinations); test-only, NO amortization / تاريخ استحقاق الاختبار السنوي للشهرة: يحدده المستأجر بنفسه، والسجل فارغ بحكم التصميم حتى تسجيل الاستحواذات';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 257)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
