-- PHASE-068 (W-319 — T-01, CR-44, dated 2026-12-21) ·
-- migration 0268 · THE RECURRING-COMMERCE FAMILY SLOT (the master
-- plan's D-01 shape + D-02/D-03/D-06 floors; the 0261 table-migration
-- precedent): the second engine — recurring DOCUMENT generation (the
-- shipped `contract_invoices` idempotency pattern generalized, never
-- duplicated — the fences §8 law) — powering generic recurring
-- invoices (L1-04) and customer standing orders (L1-15, the
-- supplier-side `blanket_orders` release discipline mirrored on the
-- customer side):
--
--   §1 recurring_invoice_templates (TENANT-SCOPED, D-02 — the
--     register): the generic recurring sales-invoice template —
--     customer, cycle, validity window, the lines jsonb (the template
--     payload the generation run stamps), currency, the
--     next_run/last_run pair (the due-board cursor), and the
--     DRAFT/ACTIVE/PAUSED/RETIRED ladder (the terminals are UPDATEs,
--     never deletes — the D-03 register law). NOT tied to a service
--     contract (the contract-bound recurring billing stays the
--     012/019 cluster's own `contract_invoices` machinery — extended,
--     never re-implemented).
--   §2 recurring_invoice_runs (TENANT-SCOPED, APPEND-ONLY — the D-03
--     fact-ledger law): the idempotent run ledger — one row per
--     (template, period_key) EVER (the partial unique: the
--     concurrent double-fire is a constraint violation ⇒ the graceful
--     skip, the `contract_invoices` precedent verbatim), the
--     GENERATED/SKIPPED/FAILED outcome (rows land in their final
--     state at birth — the 0262 actuarial-run class: a run row is a
--     fact, re-runs are NEW rows for NEW periods, never edits), the
--     generated invoice link, and the error text (the FAILED row is
--     the failure's own record — the standard overdue/notification
--     events the dunning ladder 039 + the comms hub 041 already
--     consume ride the W-325 writer).
--   §3 standing_orders (TENANT-SCOPED, D-02 — the customer-side
--     `blanket_orders` mirror, the fences §8 law: the release
--     DISCIPLINE mirrored, the release ledger itself NOT a new
--     register — the generated sales orders ARE the releases): the
--     order template (the price-locked lines jsonb), the cycle, the
--     validity window, the max-commitment cap + the released_amount
--     accumulator + the next-release/last-release period stamps (the
--     idempotent-per-period-key cursor — the over-release is the
--     W-326 writer's own typed rejection, never a silent cap), and
--     the DRAFT/ACTIVE/PAUSED/CLOSED/RETIRED ladder.
--
--   THE D-01 DISCLOSURE: the chain 267 → 268 · ENTITY_CATALOG 530 →
--   533 (THREE tables this slot; the phase's SEVEN together: 528 →
--   535) · TENANT_TABLES_REGISTRY 492 → 495 this slot (→ 497 at the
--   phase) · the permissions drift 503 UNCHANGED this slot (the NINE
--   keys land in 0270) · ROUTE_PERMISSIONS 1,973 UNCHANGED
--   (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): the generated documents post
--   through the EXISTING document chains (the invoice + order
--   lifecycles' own posting machinery); the recurring engine
--   generates, it never posts a journal of its own.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. recurring_invoice_templates (D-02 — the generic recurring
--    sales-invoice register: customer + cycle + validity + the lines
--    payload; the contract-bound recurring billing stays the shipped
--    contract_invoices machinery — this register is the NOT-tied-to-a-
--    contract surface the spec §2.6 letter demands).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recurring_invoice_templates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "name" varchar(160) NOT NULL,
  "name_ar" varchar(160),
  "customer_id" uuid NOT NULL,
  "cycle" varchar(20) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date,
  "next_run_date" date NOT NULL,
  "last_run_at" timestamptz,
  "lines" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "currency_code" varchar(3) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_recurring_invoice_templates PRIMARY KEY ("id"),
  CONSTRAINT uq_recurring_invoice_templates_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_recurring_invoice_templates_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_recurring_invoice_templates_customer FOREIGN KEY ("customer_id", "tenant_id")
    REFERENCES "partners" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_recurring_invoice_templates_cycle_values
    CHECK ("cycle" IN ('DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY')),
  CONSTRAINT ck_recurring_invoice_templates_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'PAUSED', 'RETIRED')),
  CONSTRAINT ck_recurring_invoice_templates_window
    CHECK ("end_date" IS NULL OR "end_date" >= "start_date")
);

--> statement-breakpoint
-- The due-board probe (the generation job's own scan — the tenant's
-- active templates by next run, the recurring_journals ix_*_tenant_due
-- shape).
CREATE INDEX IF NOT EXISTS ix_recurring_invoice_templates_tenant_due
  ON "recurring_invoice_templates" ("tenant_id", "status", "next_run_date");

--> statement-breakpoint
-- The customer walk probe (the templates per customer — the recurring
-- register's own board, W-325).
CREATE INDEX IF NOT EXISTS ix_recurring_invoice_templates_tenant_customer
  ON "recurring_invoice_templates" ("tenant_id", "customer_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. recurring_invoice_runs (D-03/D-06 — THE APPEND-ONLY IDEMPOTENT
--    RUN LEDGER: one row per (template, period_key) EVER; rows land in
--    their final state at birth; INSERT + SELECT only — the
--    contract_invoices precedent generalized, the concurrent
--    double-fire a graceful skip).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recurring_invoice_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "template_id" uuid NOT NULL,
  "period_key" varchar(10) NOT NULL,
  "invoice_id" uuid,
  "outcome" varchar(20) NOT NULL,
  "ran_at" timestamptz NOT NULL DEFAULT now(),
  "error" text,
  CONSTRAINT pk_recurring_invoice_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_recurring_invoice_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_recurring_invoice_runs_template FOREIGN KEY ("template_id", "tenant_id")
    REFERENCES "recurring_invoice_templates" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_recurring_invoice_runs_invoice FOREIGN KEY ("invoice_id", "tenant_id")
    REFERENCES "sales_invoices" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_recurring_invoice_runs_outcome_values
    CHECK ("outcome" IN ('GENERATED', 'SKIPPED', 'FAILED')),
  CONSTRAINT ck_recurring_invoice_runs_generated_shape
    CHECK (
      ("outcome" = 'GENERATED') = ("invoice_id" IS NOT NULL)
    ),
  CONSTRAINT ck_recurring_invoice_runs_failed_shape
    CHECK ("outcome" <> 'FAILED' OR "error" IS NOT NULL)
);

--> statement-breakpoint
-- THE IDEMPOTENT-RUN GUARD (D-06 — the contract_invoices partial-unique
-- precedent verbatim): one run row per (template, period) EVER — the
-- concurrent double-fire violates the partial unique ⇒ the graceful
-- skip.
CREATE UNIQUE INDEX IF NOT EXISTS uq_recurring_invoice_runs_tenant_period
  ON "recurring_invoice_runs" ("tenant_id", "template_id", "period_key");

--> statement-breakpoint
-- The run-history fold probe (the template's runs, time-ordered — the
-- recurring register board + the failure watch, W-325).
CREATE INDEX IF NOT EXISTS ix_recurring_invoice_runs_tenant_template
  ON "recurring_invoice_runs" ("tenant_id", "template_id", "ran_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. standing_orders (D-02 — the customer-side blanket_orders mirror:
--    the release discipline — max-commitment caps + the released
--    accumulator + the per-period release stamps — mirrored, the
--    release ledger itself NOT a new register [the fences §8 law: the
--    blanket_orders discipline mirrored, never re-invented; the
--    generated sales orders ARE the releases]; the over-release typed
--    rejection is the W-326 writer's own act, never a silent cap).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "standing_orders" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "standing_no" varchar(40) NOT NULL,
  "customer_id" uuid NOT NULL,
  "title" varchar(160) NOT NULL,
  "title_ar" varchar(160),
  "cycle" varchar(20) NOT NULL,
  "valid_from" date NOT NULL,
  "valid_to" date NOT NULL,
  "next_release_date" date NOT NULL,
  "last_release_period_key" varchar(10),
  "max_commitment_amount" numeric(19,4) NOT NULL,
  "released_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "price_locked" boolean NOT NULL DEFAULT false,
  "lines" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "currency_code" varchar(3) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_standing_orders PRIMARY KEY ("id"),
  CONSTRAINT uq_standing_orders_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_standing_orders_tenant_no UNIQUE ("tenant_id", "standing_no"),
  CONSTRAINT fk_standing_orders_customer FOREIGN KEY ("customer_id", "tenant_id")
    REFERENCES "partners" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_standing_orders_cycle_values
    CHECK ("cycle" IN ('DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY')),
  CONSTRAINT ck_standing_orders_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'PAUSED', 'CLOSED', 'RETIRED')),
  CONSTRAINT ck_standing_orders_window
    CHECK ("valid_to" >= "valid_from"),
  CONSTRAINT ck_standing_orders_commitment_positive
    CHECK ("max_commitment_amount" > 0),
  CONSTRAINT ck_standing_orders_released_nonnegative
    CHECK ("released_amount" >= 0 AND "released_amount" <= "max_commitment_amount")
);

--> statement-breakpoint
-- The release-due board probe (the generation job's own scan — the
-- tenant's active standing orders by next release, the
-- blanket_orders ix_*_tenant_status shape).
CREATE INDEX IF NOT EXISTS ix_standing_orders_tenant_status
  ON "standing_orders" ("tenant_id", "status", "next_release_date");

--> statement-breakpoint
-- The customer walk probe (the standing orders per customer — the
-- commitment-cap board, W-326).
CREATE INDEX IF NOT EXISTS ix_standing_orders_tenant_customer
  ON "standing_orders" ("tenant_id", "customer_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the D-02 tenant-plane law: ALL THREE registers are the
--    tenant's own commerce data (the 0200 §2 precedent verbatim). NO
--    platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "recurring_invoice_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recurring_invoice_templates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"recurring_invoice_templates"');
--> statement-breakpoint
ALTER TABLE "recurring_invoice_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recurring_invoice_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"recurring_invoice_runs"');
--> statement-breakpoint
ALTER TABLE "standing_orders" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "standing_orders" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"standing_orders"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'recurring_invoice_templates',
    'recurring_invoice_runs',
    'standing_orders'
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
-- 5. Grants — the standing house discipline (the 0249/0260 shape): the
--    TWO registers carry S/I/U (the PAUSED/RETIRED/CLOSED terminals
--    are UPDATEs, never deletes — the D-03 register law); the RUN
--    LEDGER carries INSERT + SELECT ONLY (the append-only fact floor —
--    a run row is a fact, re-runs are new rows for new periods, never
--    edits; the reward_credits/ecl_runs class); NO app-role DELETE
--    anywhere; read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "recurring_invoice_templates", "recurring_invoice_runs", "standing_orders" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "recurring_invoice_templates" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "recurring_invoice_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "standing_orders" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "recurring_invoice_templates", "recurring_invoice_runs", "standing_orders" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "recurring_invoice_templates", "recurring_invoice_runs", "standing_orders" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "recurring_invoice_templates" IS 'PHASE-068 (W-319, T-01, D-02; CR-44): the generic recurring sales-invoice template register — customer, cycle, validity, the lines payload, the due cursor; NOT tied to a service contract (the contract-bound recurring billing stays the shipped contract_invoices machinery) / سجل قوالب الفواتير المتكررة: العميل والدورة والصلاحية والبنود ومؤشر الاستحقاق، دون ربط بعقد خدمة';
--> statement-breakpoint
COMMENT ON TABLE "recurring_invoice_runs" IS 'PHASE-068 (W-319, T-01, D-03/D-06; CR-44): the append-only idempotent recurring-generation run ledger — one row per (template, period) EVER (the concurrent double-fire a graceful skip, the contract_invoices precedent), GENERATED/SKIPPED/FAILED at birth, the generated invoice link + the failure record / سجل تشغيلات التوليد المتكرر: صف واحد لكل فترة، والنتيجة عند الولادة، والفاتورة المولدة أو خطأ الفشل';
--> statement-breakpoint
COMMENT ON TABLE "standing_orders" IS 'PHASE-068 (W-319, T-01, D-02; CR-44): the customer standing-order register — the supplier-side blanket_orders release discipline mirrored: the order template, the cycle, the validity window, the max-commitment cap + the released accumulator + the per-period release stamps (the over-release a typed rejection at the writer, never a silent cap); the generated sales orders ARE the releases — no second register / سجل الأوامر الدائمة لجانب العملاء: مرآة انضباط أوامر التغطية الشرائية بسقف الالتزام والمتراكم وختم الفترة، والأوامر المولدة هي الإفراجات ذاتها';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 268)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
