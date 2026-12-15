-- PHASE-063 (W-230 — the plan-own foundation wave, dated 2026-12-14) ·
-- migration 0230 · THE ISLAMIC FINANCE SLOT (CR-33 — the Gulf & Arabic
-- Differentiators foundation's second slot; the master plan's D-06
-- shape): the murabaha/tawarruq template pack + the contracts + the
-- installment schedules — **NO INTEREST BY CONSTRUCTION** (G-79's own
-- register; the golden row itself lands ATOMIC with the T-08 writer at
-- W-238, the 061 D-20 binding-at-the-delivery precedent).
--
--   §1 islamic_finance_products: the template pack — structure IN
--     (murabaha, tawarruq) + the THREE account refs bound to the
--     CHART_OF_ACCOUNTS: the cost account · the markup-receivable
--     account · the Islamic-finance-profit account (the pairwise-distinct
--     CHECK floor — cost ≠ receivable ≠ profit, G-79's own shape).
--   §2 islamic_finance_contracts: customer (partners FK) + product +
--     cost amount + FIXED markup (numeric(19,4) — the money-decimals law;
--     the deferred installment markup is recognized ONCE as fixed profit
--     and NEVER re-valued with time) + installment count + the SoD
--     stamps (created_by ≠ posted_by — the phase doc's own law: creator
--     ≠ poster).
--   §3 islamic_finance_installments: the schedule — contract FK + seq
--     + due dates + the cost/markup/total split (the CHECK floor:
--     total = cost + markup, the murabaha identity) + status.
--
--   THE D-01/D-14 DISCLOSURE: the chain 229 → 230 · ENTITY_CATALOG
--   486 → 489 (THREE tables this slot; the three slots' +5 together:
--   484 → 489) · the permissions drift 467 UNCHANGED (the FIVE keys
--   land in 0231 — the grants ALWAYS last) · ROUTE_PERMISSIONS 1,742
--   UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero routes
--   before the service waves).
--
--   THE STANDING INVARIANTS (D-16): every posting set rides the
--   EXISTING posting engine (the INV-001…022 monopoly — never a second
--   posting path); the amounts ride numeric(19,4); the RLS monopoly
--   (tenant_id + the registry + the A1–A10 teeth); the reversals-only
--   undo law. NO interest-bearing structure exists in this slot by
--   construction (the phase doc's own design law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. islamic_finance_products (D-06 — the murabaha/tawarruq template
--    pack; the account refs bound to the CHART_OF_ACCOUNTS purposes).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "islamic_finance_products" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "structure" text NOT NULL,
  "cost_account_id" uuid NOT NULL REFERENCES "accounts" ("id") ON DELETE RESTRICT,
  "markup_receivable_account_id" uuid NOT NULL REFERENCES "accounts" ("id") ON DELETE RESTRICT,
  "profit_account_id" uuid NOT NULL REFERENCES "accounts" ("id") ON DELETE RESTRICT,
  "status" text NOT NULL DEFAULT 'active',
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_islamic_finance_products PRIMARY KEY ("id"),
  CONSTRAINT uq_islamic_finance_products_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_islamic_finance_products_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_islamic_finance_products_structure_values
    CHECK ("structure" IN ('murabaha', 'tawarruq')),
  CONSTRAINT ck_islamic_finance_products_status_values
    CHECK ("status" IN ('active', 'retired')),
  CONSTRAINT ck_islamic_finance_products_accounts_distinct
    CHECK ("cost_account_id" <> "markup_receivable_account_id"
       AND "cost_account_id" <> "profit_account_id"
       AND "markup_receivable_account_id" <> "profit_account_id")
);

--> statement-breakpoint
-- The template-board probe: the tenant's products by structure + status
-- (the OA-06 budget row P5 — the EXPLAIN-verified hot path at the
-- migration spec).
CREATE INDEX IF NOT EXISTS ix_islamic_finance_products_tenant_structure
  ON "islamic_finance_products" ("tenant_id", "structure", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. islamic_finance_contracts (D-06 — the customer financing register;
--    fixed markup, never re-valued with time; the SoD stamps).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "islamic_finance_contracts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "contract_no" text NOT NULL,
  "customer_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE RESTRICT,
  "product_id" uuid NOT NULL REFERENCES "islamic_finance_products" ("id") ON DELETE RESTRICT,
  "cost_amount" numeric(19,4) NOT NULL,
  "markup_amount" numeric(19,4) NOT NULL,
  "installment_count" integer NOT NULL,
  "start_date" date NOT NULL,
  "status" text NOT NULL DEFAULT 'draft',
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "posted_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "posted_at" timestamptz,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_islamic_finance_contracts PRIMARY KEY ("id"),
  CONSTRAINT uq_islamic_finance_contracts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_islamic_finance_contracts_tenant_no UNIQUE ("tenant_id", "contract_no"),
  CONSTRAINT ck_islamic_finance_contracts_amounts
    CHECK ("cost_amount" >= 0 AND "markup_amount" >= 0),
  CONSTRAINT ck_islamic_finance_contracts_installments
    CHECK ("installment_count" >= 1 AND "installment_count" <= 480),
  CONSTRAINT ck_islamic_finance_contracts_status_values
    CHECK ("status" IN ('draft', 'active', 'completed', 'cancelled')),
  CONSTRAINT ck_islamic_finance_contracts_posted_pair
    CHECK (("posted_at" IS NULL AND "posted_by" IS NULL)
        OR ("posted_at" IS NOT NULL AND "posted_by" IS NOT NULL))
);

--> statement-breakpoint
-- The customer-portfolio probe: the tenant's contracts by status +
-- customer (the OA-06 budget row P3 — the EXPLAIN-verified hot path at
-- the migration spec).
CREATE INDEX IF NOT EXISTS ix_islamic_finance_contracts_tenant_status_customer
  ON "islamic_finance_contracts" ("tenant_id", "status", "customer_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. islamic_finance_installments (D-06 — the deferred schedule; the
--    cost/markup split makes the murabaha identity explicit at the SQL
--    floor: total = cost + markup).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "islamic_finance_installments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "contract_id" uuid NOT NULL REFERENCES "islamic_finance_contracts" ("id") ON DELETE CASCADE,
  "seq_no" integer NOT NULL,
  "due_date" date NOT NULL,
  "total_amount" numeric(19,4) NOT NULL,
  "cost_amount" numeric(19,4) NOT NULL,
  "markup_amount" numeric(19,4) NOT NULL,
  "status" text NOT NULL DEFAULT 'scheduled',
  "paid_on" date,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_islamic_finance_installments PRIMARY KEY ("id"),
  CONSTRAINT uq_islamic_finance_installments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_islamic_finance_installments_contract_seq
    UNIQUE ("tenant_id", "contract_id", "seq_no"),
  CONSTRAINT ck_islamic_finance_installments_seq
    CHECK ("seq_no" >= 1),
  CONSTRAINT ck_islamic_finance_installments_amounts
    CHECK ("total_amount" >= 0 AND "cost_amount" >= 0 AND "markup_amount" >= 0),
  CONSTRAINT ck_islamic_finance_installments_identity
    CHECK ("total_amount" = ("cost_amount" + "markup_amount")),
  CONSTRAINT ck_islamic_finance_installments_status_values
    CHECK ("status" IN ('scheduled', 'due', 'paid', 'waived', 'cancelled')),
  CONSTRAINT ck_islamic_finance_installments_paid_pair
    CHECK ("paid_on" IS NULL OR "status" = 'paid')
);

--> statement-breakpoint
-- The schedule probe: the contract's installments by due date (the
-- OA-06 budget row P4 — the EXPLAIN-verified hot path at the migration
-- spec).
CREATE INDEX IF NOT EXISTS ix_islamic_finance_installments_tenant_contract_due
  ON "islamic_finance_installments" ("tenant_id", "contract_id", "due_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the three registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "islamic_finance_products" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "islamic_finance_products" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"islamic_finance_products"');
--> statement-breakpoint
ALTER TABLE "islamic_finance_contracts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "islamic_finance_contracts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"islamic_finance_contracts"');
--> statement-breakpoint
ALTER TABLE "islamic_finance_installments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "islamic_finance_installments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"islamic_finance_installments"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'islamic_finance_products',
    'islamic_finance_contracts',
    'islamic_finance_installments'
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
-- 5. Grants — the standing house discipline: the products register is
--    the live-config management plane (full CRUD); the contracts +
--    installments are FINANCIAL RECORDS — a contract is cancelled, never
--    deleted (the reversals-only spirit), so both carry NO app-role
--    DELETE (the A5 arm asserts the grant-denial shape); every posting
--    act rides the EXISTING posting engine under the standing
--    accounting keys. Read to erp_readonly + erp_definer (the 0200 §3
--    shape).
--> statement-breakpoint
REVOKE ALL ON "islamic_finance_products", "islamic_finance_contracts", "islamic_finance_installments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "islamic_finance_products" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "islamic_finance_contracts" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "islamic_finance_installments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "islamic_finance_products", "islamic_finance_contracts", "islamic_finance_installments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "islamic_finance_products", "islamic_finance_contracts", "islamic_finance_installments" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "islamic_finance_products" IS 'PHASE-063 (W-230, D-06): the murabaha/tawarruq template pack — the three account refs (cost · markup-receivable · Islamic-finance-profit) bound to the chart of accounts, pairwise distinct (G-79''s own shape); the platform ships accounting structures, NOT religious rulings / قوالب المرابحة والتورق: مراجع الحسابات الثلاثة المربوطة بدليل الحسابات — المنصة تقدم هياكل محاسبية لا فتاوى شرعية';
--> statement-breakpoint
COMMENT ON TABLE "islamic_finance_contracts" IS 'PHASE-063 (W-230, D-06): the Islamic-finance contracts — cost + FIXED markup (recognized ONCE as profit, never re-valued with time; ZERO interest by construction); the SoD stamps: creator ≠ poster / عقود التمويل الإسلامي: التكلفة والربح الثابت بلا أي فوائد بالتصميم — فصل الإنشاء عن الترحيل';
--> statement-breakpoint
COMMENT ON TABLE "islamic_finance_installments" IS 'PHASE-063 (W-230, D-06): the installment schedules — the cost/markup/total split with the murabaha identity at the SQL floor (total = cost + markup) / جداول الأقساط: تقسيم التكلفة والربح مع هوية المرابحة في حدود القاعدة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 230)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
