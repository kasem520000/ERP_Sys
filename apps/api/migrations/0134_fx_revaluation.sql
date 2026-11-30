-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0134 · THE FX REVALUATION ENGINE (A-03, D-07, G-68): the
-- per-period run register (approval-gated — D-10's first treasury
-- document) + the per-account · per-currency unrealized lines + the
-- hedge contracts (S-19/DF-55 — the positions that net into the runs).
--
--   §1 fx_revaluation_runs: the run lifecycle DRAFT → PENDING_APPROVAL
--     (the approval gate's own submit transition — the vocabulary
--     mapping law, the journal class) → POSTED (the journal through
--     the golden rules; G-68: every run's lines balance EXACTLY —
--     Σ DR = Σ CR) with the journal_entry_id + the auto-reversal pair's
--     reversal_entry_id (D-07: the reversal lands in the NEXT period as
--     the run's own paired entry — the platform's existing reversal
--     machinery, never a parallel one) + CANCELLED. THE DEFAULT-OFF
--     POLICY PRESERVED: the settings key
--     accounting.fx_revaluation_enabled (fail-closed false, the G-19
--     policy) — a tenant's enablement is tenant DATA, never a seed.
--   §2 fx_revaluation_lines: the per-account figures — the pre-reval
--     balance (base), the period-end rate used, the revalued balance,
--     the NET unrealized magnitude (positive, the direction law —
--     DEBIT|CREDIT, the journal_lines discipline) + the signed hedge
--     offset (the hedges' netting contribution, 0 when none). The
--     (tenant, run, account, currency) uniqueness.
--   §3 fx_hedge_contracts: the hedge positions — the contract number
--     (uq per tenant), the covered currency, the notional (document
--     and base), the contracted rate, the window (start/maturity), the
--     LONG/SHORT direction, the ACTIVE|SETTLED|CANCELLED status, the
--     optional settlement run.
--
--   THE D-02 DISCLOSURE: the chain 133 → 134 · ENTITY_CATALOG 362 →
--   365 (THREE tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the run register GATES and
--   RECORDS; the posting engine posts — zero account purposes seeded
--   here (the fx gain/loss purposes are the engine's own mapping
--   plane, consumed never re-declared).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The run register (D-07/D-10 — approval-gated).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fx_revaluation_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "run_no" text NOT NULL,
  "run_date" date NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  -- The reversal pair's landing period (D-07: the NEXT period).
  "reversal_period_id" uuid,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "journal_entry_id" uuid,
  "reversal_entry_id" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_fx_revaluation_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_fx_revaluation_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_fx_revaluation_runs_tenant_no UNIQUE ("tenant_id", "run_no"),
  -- THE LIFECYCLE (D-10's journal-class vocabulary; the approval gate
  -- binds the WorkflowGateway at W-54's wiring — the trigger registry
  -- member fx_revaluation_run, the 0136 widening).
  CONSTRAINT ck_fx_revaluation_runs_status
    CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'CANCELLED')),
  -- THE POSTED FLOOR: the posted run carries its journal TOGETHER with
  -- its reversal pair (G-68's own record — the auto-reversal is the
  -- run's own paired entry, never an orphan).
  CONSTRAINT ck_fx_revaluation_runs_posted_shape
    CHECK (
      "status" <> 'POSTED'
      OR ("journal_entry_id" IS NOT NULL AND "reversal_entry_id" IS NOT NULL
          AND "reversal_period_id" IS NOT NULL)
    ),
  CONSTRAINT fk_fx_revaluation_runs_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_fx_revaluation_runs_reversal_period
    FOREIGN KEY ("reversal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_fx_revaluation_runs_run_no_shape
    CHECK ("run_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_fx_revaluation_runs_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- ONE RUN PER PERIOD: the partial unique — a second run on the same
-- period is refused while one stands un-cancelled (the period's
-- revaluation is single-shot; a correction is a new period's run or
-- the reversal pair's own arithmetic).
CREATE UNIQUE INDEX IF NOT EXISTS uq_fx_revaluation_runs_tenant_period_live
  ON "fx_revaluation_runs" ("tenant_id", "fiscal_period_id")
  WHERE "status" <> 'CANCELLED';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fx_revaluation_runs_tenant_status_date
  ON "fx_revaluation_runs" ("tenant_id", "status", "run_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The per-account lines (D-07 — the unrealized figures).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fx_revaluation_lines" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "run_id" uuid NOT NULL,
  "account_id" uuid NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "balance_base" numeric(19, 4) NOT NULL,
  "rate" numeric(19, 8) NOT NULL,
  "revalued_base" numeric(19, 4) NOT NULL,
  "unrealized_base" numeric(19, 4) NOT NULL,
  "unrealized_direction" text NOT NULL,
  "hedge_offset_base" numeric(19, 4) NOT NULL DEFAULT 0,
  CONSTRAINT pk_fx_revaluation_lines PRIMARY KEY ("id"),
  CONSTRAINT uq_fx_revaluation_lines_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_fx_revaluation_lines_run_account_currency
    UNIQUE ("tenant_id", "run_id", "account_id", "currency_code"),
  -- THE DIRECTION LAW (the journal_lines discipline: positive
  -- magnitudes + the DEBIT/CREDIT direction, never signed amounts).
  CONSTRAINT ck_fx_revaluation_lines_direction
    CHECK ("unrealized_direction" IN ('DEBIT', 'CREDIT')),
  CONSTRAINT ck_fx_revaluation_lines_magnitude
    CHECK ("unrealized_base" > 0),
  CONSTRAINT ck_fx_revaluation_lines_rate
    CHECK ("rate" > 0),
  CONSTRAINT ck_fx_revaluation_lines_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT fk_fx_revaluation_lines_run
    FOREIGN KEY ("run_id", "tenant_id")
    REFERENCES "fx_revaluation_runs" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_fx_revaluation_lines_account
    FOREIGN KEY ("account_id", "tenant_id")
    REFERENCES "accounts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fx_revaluation_lines_tenant_run
  ON "fx_revaluation_lines" ("tenant_id", "run_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fx_revaluation_lines_tenant_account
  ON "fx_revaluation_lines" ("tenant_id", "account_id", "currency_code");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The hedge contracts (S-19/DF-55 — the positions netting into runs).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fx_hedge_contracts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "contract_no" text NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "notional_amount" numeric(19, 4) NOT NULL,
  "notional_base" numeric(19, 4) NOT NULL,
  "rate" numeric(19, 8) NOT NULL,
  "direction" text NOT NULL,
  "start_date" date NOT NULL,
  "maturity_date" date NOT NULL,
  "counterparty" text,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "settled_run_id" uuid,
  "note" text,
  CONSTRAINT pk_fx_hedge_contracts PRIMARY KEY ("id"),
  CONSTRAINT uq_fx_hedge_contracts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_fx_hedge_contracts_tenant_no UNIQUE ("tenant_id", "contract_no"),
  CONSTRAINT ck_fx_hedge_contracts_direction
    CHECK ("direction" IN ('LONG', 'SHORT')),
  CONSTRAINT ck_fx_hedge_contracts_status
    CHECK ("status" IN ('ACTIVE', 'SETTLED', 'CANCELLED')),
  CONSTRAINT ck_fx_hedge_contracts_notional
    CHECK ("notional_amount" > 0 AND "notional_base" > 0),
  CONSTRAINT ck_fx_hedge_contracts_rate
    CHECK ("rate" > 0),
  -- THE WINDOW LAW: maturity on or after start.
  CONSTRAINT ck_fx_hedge_contracts_window
    CHECK ("maturity_date" >= "start_date"),
  -- THE SETTLEMENT FLOOR: only a SETTLED contract carries its run.
  CONSTRAINT ck_fx_hedge_contracts_settled_shape
    CHECK (("status" = 'SETTLED') = ("settled_run_id" IS NOT NULL)),
  CONSTRAINT ck_fx_hedge_contracts_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_fx_hedge_contracts_contract_no_shape
    CHECK ("contract_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fx_hedge_contracts_tenant_currency_status
  ON "fx_hedge_contracts" ("tenant_id", "currency_code", "status", "maturity_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the three tables.
--> statement-breakpoint
ALTER TABLE "fx_revaluation_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fx_revaluation_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"fx_revaluation_runs"');
--> statement-breakpoint
ALTER TABLE "fx_revaluation_lines" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fx_revaluation_lines" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"fx_revaluation_lines"');
--> statement-breakpoint
ALTER TABLE "fx_hedge_contracts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fx_hedge_contracts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"fx_hedge_contracts"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fx_revaluation_runs', 'fx_revaluation_lines', 'fx_hedge_contracts'] LOOP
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
-- 5. Grants — the evidence discipline (the registers GATE and RECORD;
--    the engine posts; no DELETE on any of the three).
--> statement-breakpoint
REVOKE ALL ON "fx_revaluation_runs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "fx_revaluation_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "fx_revaluation_runs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "fx_revaluation_runs" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "fx_revaluation_lines" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "fx_revaluation_lines" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "fx_revaluation_lines" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "fx_revaluation_lines" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "fx_hedge_contracts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "fx_hedge_contracts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "fx_hedge_contracts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "fx_hedge_contracts" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "fx_revaluation_runs" IS 'PHASE-053 (W-52, T-01, A-03/D-07/G-68): the per-period FX revaluation run register — approval-gated, the journal through the golden rules, the auto-reversal pair in the next period / سجل دورات إعادة تقييم العملات: دورة لكل فترة، بموافقة، وقيود وفق القواعد الذهبية، وعكس تلقائي في الفترة التالية';

--> statement-breakpoint
COMMENT ON TABLE "fx_revaluation_lines" IS 'PHASE-053 (W-52, T-01, A-03/D-07): the per-account · per-currency unrealized figures — the balance, the period-end rate, the revalued balance, the net magnitude + direction, the hedge offset / بنود إعادة التقييم: لكل حساب وعملة، الرصيد وسعر الإقفال والرصيد المعاد والمقدار الصافي مع اتجاهه، ومقابلة التحوطات';

--> statement-breakpoint
COMMENT ON TABLE "fx_hedge_contracts" IS 'PHASE-053 (W-52, T-01, S-19/DF-55): the FX hedge positions — the notional, the contracted rate, the window, the LONG/SHORT direction — netting into the runs / عقود تحوط العملة: القيمة والسعر التعاقدي والنافذة والاتجاه، وتُقابل ضمن الدورات';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 134)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
