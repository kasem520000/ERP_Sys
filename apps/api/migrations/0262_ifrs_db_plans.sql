-- PHASE-067 (W-302 — T-01, CR-43, dated 2026-12-19) ·
-- migration 0262 · THE IFRS DB-PLANS-FAMILY SLOT (the master plan's D-01
-- shape + D-02/D-03/D-05/D-16 floors; the 0260/0261 table-migration
-- precedent): the THREE IAS 19 defined-benefit tables (L2-08/L2-09 —
-- the plan register, the versioned assumption register, and the
-- append-only run history the spec §2.4's own letter demands):
--
--   §1 db_plans (TENANT-SCOPED, D-02 — the IAS 19 plan register): the
--     benefit formula per plan (the register computes; it never
--     advises — the spec's own out-of-scope letter), the
--     presentation currency, and the status ladder with the CLOSED
--     + RETIRED terminals (UPDATEs, never deletes — the D-03 register
--     law). The plan's position reconciles READ-ONLY against the
--     029/046 payroll EOS data (D-16 — the feed, never a
--     duplication: no payroll column is copied here).
--   §2 actuarial_assumptions (TENANT-SCOPED, D-05 — the VERSIONED
--     assumption register): the discount rate · the salary growth ·
--     the mortality table citation · the turnover rate — EVERY rate
--     carrying its NOT-NULL source evidence (the D-05 worksheet law
--     at the schema floor, the ecl_rates/BR-113 class — no
--     fabricated rates, ever), versioned by the effective_from date
--     (ONE active version per plan — the partial unique index), the
--     RETIRED terminal as an UPDATE.
--   §3 actuarial_runs (TENANT-SCOPED, APPEND-ONLY — the D-03 fact
--     ledger law, the spec §2.4's "run history"): one row per
--     valuation run — the assumption version consumed (the snapshot
--     jsonb as taken at run time), the computed service cost / net
--     interest / remeasurement set, the ±reasonable-shift
--     sensitivity results (the disclosure's own source), the
--     COMPLETED ⇔ journal shape (the service/interest posting rides
--     the engine — G-87 landing at W-314), and the BOUNDED-RUN law
--     (a run row is a fact; re-runs are NEW rows, never edits —
--     the ecl_runs class); INSERT + SELECT only.
--
--   THE D-01 DISCLOSURE: the chain 261 → 262 · ENTITY_CATALOG 521 →
--   524 (THREE tables this slot; the phase's ELEVEN together: 517 →
--   528) · TENANT_TABLES_REGISTRY 483 → 486 this slot (→ 490 at the
--   phase, the claim chain) · the permissions drift 494 UNCHANGED
--   this slot (the NINE ifrs keys land in 0265) · ROUTE_PERMISSIONS
--   1,907 UNCHANGED (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): every DB posting — the
--   service cost + the net interest in P&L + the remeasurement into
--   the equity reserve (the OCI-style reserve discipline, G-87) —
--   rides the EXISTING posting engine through the journal_id link;
--   NEVER a direct journal INSERT. The data-weight law (D-16): the
--   position computation over payroll history rides BOUNDED runs +
--   the EXPLAIN budgets + the READ-ONLY consumption — the EOS data
--   is the feed, never duplicated.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. db_plans (D-02 — the IAS 19 plan register: the benefit formula per
--    plan — the register computes, it never advises; the payroll EOS
--    reconciliation is READ-ONLY consumption, no payroll column is
--    copied here).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "db_plans" (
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
  "benefit_formula" text NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_db_plans PRIMARY KEY ("id"),
  CONSTRAINT uq_db_plans_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_db_plans_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_db_plans_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'CLOSED', 'RETIRED'))
);

--> statement-breakpoint
-- The plan board probe (the tenant's plans by status — the console
-- listing + the closed-plan watch list, W-307).
CREATE INDEX IF NOT EXISTS ix_db_plans_tenant_status
  ON "db_plans" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. actuarial_assumptions (D-05 — the VERSIONED assumption register:
--    the discount rate · the salary growth · the mortality table
--    citation · the turnover rate — EVERY rate carrying its NOT-NULL
--    source evidence; versioned by effective_from with ONE active
--    version per plan).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "actuarial_assumptions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "plan_id" uuid NOT NULL,
  "effective_from" date NOT NULL,
  "discount_rate" numeric(9,6) NOT NULL,
  "salary_growth_rate" numeric(9,6) NOT NULL,
  "mortality_table" varchar(160) NOT NULL,
  "turnover_rate" numeric(9,6) NOT NULL,
  "source_evidence" text NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  CONSTRAINT pk_actuarial_assumptions PRIMARY KEY ("id"),
  CONSTRAINT uq_actuarial_assumptions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_actuarial_assumptions_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_actuarial_assumptions_plan FOREIGN KEY ("plan_id", "tenant_id")
    REFERENCES "db_plans" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_actuarial_assumptions_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  CONSTRAINT ck_actuarial_assumptions_rate_bands
    CHECK (
      "discount_rate" >= 0 AND "discount_rate" <= 100
      AND "salary_growth_rate" >= 0 AND "salary_growth_rate" <= 100
      AND "turnover_rate" >= 0 AND "turnover_rate" <= 100
    )
);

--> statement-breakpoint
-- The active-version probe (ONE active assumption set per plan — the
-- run-time resolution's own anchor; a superseding version is a NEW
-- row with a later effective_from, the prior row RETIRES).
CREATE UNIQUE INDEX IF NOT EXISTS uq_actuarial_assumptions_plan_active
  ON "actuarial_assumptions" ("tenant_id", "plan_id")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
-- The version walk probe (the plan's assumption history, time-ordered
-- — the disclosure's own axis).
CREATE INDEX IF NOT EXISTS ix_actuarial_assumptions_tenant_plan_from
  ON "actuarial_assumptions" ("tenant_id", "plan_id", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. actuarial_runs (D-03 — THE APPEND-ONLY RUN-HISTORY LEDGER, the
--    spec §2.4's own "run history"): one row per valuation run — the
--    consumed assumption version + the snapshot as taken at run time
--    (the bounded-run law), the computed service cost / net interest /
--    remeasurement set, the ±reasonable-shift sensitivity results, and
--    the COMPLETED ⇔ journal shape (the engine posting link); a run
--    row is a fact, re-runs are NEW rows; INSERT + SELECT only.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "actuarial_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "plan_id" uuid NOT NULL,
  "assumptions_id" uuid NOT NULL,
  "as_of" date NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "service_cost" numeric(19,4) NOT NULL DEFAULT 0,
  "net_interest" numeric(19,4) NOT NULL DEFAULT 0,
  "remeasurement" numeric(19,4) NOT NULL DEFAULT 0,
  "journal_id" uuid,
  "assumptions_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "sensitivity_results" jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT pk_actuarial_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_actuarial_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_actuarial_runs_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_actuarial_runs_plan FOREIGN KEY ("plan_id", "tenant_id")
    REFERENCES "db_plans" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_actuarial_runs_assumptions FOREIGN KEY ("assumptions_id", "tenant_id")
    REFERENCES "actuarial_assumptions" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_actuarial_runs_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_actuarial_runs_status_values
    CHECK ("status" IN ('DRAFT', 'COMPLETED', 'REFUSED')),
  CONSTRAINT ck_actuarial_runs_journal_shape
    CHECK (("status" = 'COMPLETED' AND "journal_id" IS NOT NULL)
        OR ("status" <> 'COMPLETED' AND "journal_id" IS NULL))
);

--> statement-breakpoint
-- The run-history fold probe (the plan's runs, time-ordered — the
-- bounded-run board + the sensitivity disclosure's own source).
CREATE INDEX IF NOT EXISTS ix_actuarial_runs_tenant_plan_asof
  ON "actuarial_runs" ("tenant_id", "plan_id", "as_of");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the D-02 tenant-plane law: ALL THREE registers are the
--    tenant's own compliance data (the 0200 §2 precedent verbatim).
--    NO platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "db_plans" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "db_plans" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"db_plans"');
--> statement-breakpoint
ALTER TABLE "actuarial_assumptions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "actuarial_assumptions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"actuarial_assumptions"');
--> statement-breakpoint
ALTER TABLE "actuarial_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "actuarial_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"actuarial_runs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'db_plans',
    'actuarial_assumptions',
    'actuarial_runs'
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
-- 5. Grants — the standing house discipline (the 0249/0260/0261 shape):
--    the plan + assumption registers carry S/I/U (the RETIRED/CLOSED
--    terminals are UPDATEs, never deletes); the run-history ledger
--    carries INSERT + SELECT ONLY (the append-only fact ledger); NO
--    app-role DELETE anywhere; read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "db_plans", "actuarial_assumptions", "actuarial_runs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "db_plans" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "actuarial_assumptions" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "actuarial_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "db_plans", "actuarial_assumptions", "actuarial_runs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "db_plans", "actuarial_assumptions", "actuarial_runs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "db_plans" IS 'PHASE-067 (W-302, T-01, D-02/D-16; CR-43): the IAS 19 defined-benefit plan register — the benefit formula per plan (the register computes, it never advises), the payroll EOS reconciliation consumed READ-ONLY (the feed, never a duplication) / سجل خطط المزايا المحددة: معادلة المنفعة لكل خطة، ومطابقة نهاية الخدمة قراءة فقط بلا تكرار';
--> statement-breakpoint
COMMENT ON TABLE "actuarial_assumptions" IS 'PHASE-067 (W-302, T-01, D-05; CR-43): the versioned actuarial assumption register — the discount rate, the salary growth, the mortality table citation, and the turnover rate, EVERY rate with its NOT-NULL source evidence; ONE active version per plan, superseding versions are new rows / سجل الافتراضات الاكتوارية المرقم: معدل الخصم ونمو الرواتب وجدول الوفيات ومعدل الدوران، كل معدل بدليل مصدره، وإصدار واحد نشط لكل خطة والإحلال بإصدار جديد';
--> statement-breakpoint
COMMENT ON TABLE "actuarial_runs" IS 'PHASE-067 (W-302, T-01, D-03/D-16; CR-43): the append-only actuarial run-history ledger — one row per bounded valuation run: the consumed assumption version with its snapshot, the service cost / net interest / remeasurement set, the ±reasonable-shift sensitivity results, and the engine journal link (COMPLETED ⇔ journal present); re-runs are new rows / سجل تشغيلات التقييم الاكتواري الملحق فقط: تشغيل محدود بكل صف، الإصدار المستهلك بلقطته والنتائج وتحليل الحساسية وربط قيد المحرك، والإعادة صف جديد';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 262)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
