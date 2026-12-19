-- PHASE-067 (W-302 — T-01, CR-43, dated 2026-12-19) ·
-- migration 0261 · THE IFRS SBP-FAMILY SLOT (the master plan's D-01
-- shape + D-02/D-03/D-05/D-06 floors; the 0260 table-migration
-- precedent): the TWO IFRS 2 share-based-payment tables (L2-07):
--
--   §1 sbp_plans (TENANT-SCOPED, D-02 — the IFRS 2 plan register):
--     the settlement class EQUITY_SETTLED/CASH_SETTLED (the journal
--     discipline differs — the equity class NEVER remeasures after
--     grant; the cash class remeasures each period through the
--     engine), the vesting terms (the vesting period + the
--     conditions jsonb with the ladder — service conditions,
--     non-market performance conditions, market conditions), the
--     D-06 068-interface note (the vesting recognition PREFERs the
--     PHASE-068 schedule engine and SHIPS the manual fallback with
--     the same journals — never a blocker), and the RETIRED terminal
--     (an UPDATE, never a delete — the D-03 register law).
--   §2 sbp_grants (TENANT-SCOPED, D-02/D-05 — the IFRS 2 grant
--     register): the employee link (the composite FK to the employees
--     register), the grant date, the units granted, the grant-date
--     fair value per unit with its SOURCED MODEL INPUTS (the D-05
--     worksheet law: the model_inputs jsonb carries the documented
--     valuation inputs with their citations — no fabricated prices,
--     ever) and the NOT-NULL source evidence, the vesting-condition
--     tracking (the vesting window + the conditions_met jsonb the
--     service waves keep in step with the schedule), and the
--     forfeiture state (the FORFEITED terminal reverses the
--     remaining schedule at W-306 — the D-03 terminals-as-UPDATEs
--     law).
--
--   THE D-01 DISCLOSURE: the chain 260 → 261 · ENTITY_CATALOG 519 →
--   521 (TWO tables this slot; the phase's ELEVEN together: 517 →
--   528) · TENANT_TABLES_REGISTRY 481 → 483 this slot (→ 490 at the
--   phase, the claim chain) · the permissions drift 494 UNCHANGED
--   this slot (the NINE ifrs keys land in 0265) · ROUTE_PERMISSIONS
--   1,907 UNCHANGED (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): every SBP posting — the
--   vesting-slice expense recognition (the G-86 shape) + the
--   cash-settled remeasurement + the forfeiture reversal — rides
--   the EXISTING posting engine (the ADR-0006 seam), NEVER a direct
--   journal INSERT (the golden's canon row landing at the W-314
--   writer). The fair value is the grant-date fact the register
--   freezes: the equity class NEVER remeasures (the IFRS 2.13 law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sbp_plans (D-02 — the IFRS 2 plan register: the settlement class
--    decides the journal discipline — equity-settled freezes the
--    grant-date fair value, cash-settled remeasures through the engine;
--    the vesting terms + the conditions ladder; the D-06 note — the
--    recognition schedule PREFERs the 068 engine, the manual fallback
--    ships with the same journals).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sbp_plans" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "name" varchar(160) NOT NULL,
  "name_ar" varchar(160),
  "description" text NOT NULL,
  "settlement_type" varchar(30) NOT NULL,
  "vesting_months" integer NOT NULL,
  "vesting_conditions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_sbp_plans PRIMARY KEY ("id"),
  CONSTRAINT uq_sbp_plans_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sbp_plans_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_sbp_plans_settlement_type_values
    CHECK ("settlement_type" IN ('EQUITY_SETTLED', 'CASH_SETTLED')),
  CONSTRAINT ck_sbp_plans_vesting_months
    CHECK ("vesting_months" >= 1 AND "vesting_months" <= 600),
  CONSTRAINT ck_sbp_plans_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED'))
);

--> statement-breakpoint
-- The plan board probe (the tenant's plans by settlement class +
-- status — the console listing + the schedule watch list, W-306).
CREATE INDEX IF NOT EXISTS ix_sbp_plans_tenant_type_status
  ON "sbp_plans" ("tenant_id", "settlement_type", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. sbp_grants (D-05 — the IFRS 2 grant register: the grant-date
--    fair value per unit with its SOURCED MODEL INPUTS jsonb (the
--    documented valuation inputs with their citations — the worksheet
--    refuses to post without them, the typed rejection) + the NOT-NULL
--    source evidence; the vesting-condition tracking; the forfeiture
--    state as the FORFEITED terminal — an UPDATE, never a delete).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sbp_grants" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "plan_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "grant_date" date NOT NULL,
  "units" numeric(19,4) NOT NULL,
  "fair_value_per_unit" numeric(19,6) NOT NULL,
  "model_inputs" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "source_evidence" text NOT NULL,
  "vesting_start_date" date,
  "vesting_end_date" date,
  "conditions_met" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_sbp_grants PRIMARY KEY ("id"),
  CONSTRAINT uq_sbp_grants_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sbp_grants_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_sbp_grants_plan FOREIGN KEY ("plan_id", "tenant_id")
    REFERENCES "sbp_plans" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_sbp_grants_employee FOREIGN KEY ("employee_id", "tenant_id")
    REFERENCES "employees" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_sbp_grants_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'VESTED', 'FORFEITED', 'RETIRED')),
  CONSTRAINT ck_sbp_grants_units_positive
    CHECK ("units" > 0),
  CONSTRAINT ck_sbp_grants_fv_nonnegative
    CHECK ("fair_value_per_unit" >= 0),
  CONSTRAINT ck_sbp_grants_vesting_window
    CHECK (
      "vesting_start_date" IS NULL
      OR "vesting_end_date" IS NULL
      OR "vesting_end_date" >= "vesting_start_date"
    ),
  CONSTRAINT ck_sbp_grants_forfeited_shape
    CHECK ("status" <> 'FORFEITED' OR "vesting_end_date" IS NOT NULL)
);

--> statement-breakpoint
-- The grant board probe (the tenant's grants by status — the
-- vesting-schedule watch list + the forfeiture watch, W-306).
CREATE INDEX IF NOT EXISTS ix_sbp_grants_tenant_status
  ON "sbp_grants" ("tenant_id", "status");

--> statement-breakpoint
-- The employee walk probe (the per-employee grants — the payroll
-- read-only reconciliation's own entry point, D-16).
CREATE INDEX IF NOT EXISTS ix_sbp_grants_tenant_employee
  ON "sbp_grants" ("tenant_id", "employee_id", "grant_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law: BOTH registers are the tenant's
--    own compliance data (the 0200 §2 precedent verbatim). NO
--    platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "sbp_plans" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sbp_plans" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sbp_plans"');
--> statement-breakpoint
ALTER TABLE "sbp_grants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sbp_grants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sbp_grants"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sbp_plans',
    'sbp_grants'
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
-- 4. Grants — the standing house discipline (the 0249/0260 shape): BOTH
--    registers carry S/I/U (the RETIRED/FORFEITED terminals are
--    UPDATEs, never deletes — the D-03 register law); NO app-role
--    DELETE anywhere; read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "sbp_plans", "sbp_grants" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sbp_plans" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sbp_grants" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sbp_plans", "sbp_grants" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sbp_plans", "sbp_grants" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "sbp_plans" IS 'PHASE-067 (W-302, T-01, D-02/D-06; CR-43): the IFRS 2 share-based-payment plan register — the settlement class (equity-settled freezes the grant-date fair value; cash-settled remeasures through the engine), the vesting terms with the conditions ladder, and the 068-interface note (the recognition schedule prefers the engine; the manual fallback ships with the same journals) / سجل خطط المدفوعات على أساس الأسهم: أسلوب التسوية ومدة الاستحقاق وشروطه، والاعتراف عبر جدولة المحرك أو البديل اليدوي بالقيود ذاتها';
--> statement-breakpoint
COMMENT ON TABLE "sbp_grants" IS 'PHASE-067 (W-302, T-01, D-05; CR-43): the IFRS 2 grant register — the employee link, the grant date, the units, the grant-date fair value per unit with its sourced model inputs (no fabricated prices — the worksheet refuses to post without the citations), the vesting-condition tracking, and the forfeiture terminal that reverses the remaining schedule / سجل منح الأسهم: الموظف وتاريخ المنحة والقيمة العادلة بمدخلات موثقة المصدر وتتبع شروط الاستحقاق وحالة المصادرة العكسية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 261)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
