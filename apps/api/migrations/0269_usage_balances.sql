-- PHASE-068 (W-319 — T-01, CR-44, dated 2026-12-21) ·
-- migration 0269 · THE USAGE/BALANCE FAMILY SLOT (the master plan's
-- D-01 shape + D-02/D-03/D-07/D-15 floors; the 0261 table-migration
-- precedent): the subscription-billing depth register + the IFRS-15
-- contract-balance derived register:
--
--   §1 subscription_usage_events (TENANT-SCOPED — the metered usage
--     register): THE HONEST NAMING DEVIATION from the plan's own
--     letter, disclosed here at the schema floor: the master plan and
--     the phase doc §4 both say "usage_events", but `usage_events` is
--     ALREADY the PHASE-065 growth telemetry register (migration
--     0237 §2 — the platform usage analytics with its own structural
--     privacy law: the closed event vocabulary, NO payload column at
--     all); a second table of the same name is physically impossible
--     and reusing the growth register would violate BOTH its privacy
--     law and the metered-billing shape — the plan's own D-01 "the
--     live journal is the authority" settles it: the subscription
--     metering register is subscription_usage_events, the seven-table
--     count UNCHANGED (D-02's 528 → 535 holds). The register: the
--     service-contract link + the fee-item link (the metered
--     service), the event timestamp, the quantity + unit, and the
--     UNRATED/RATED ladder — the D-07 METERED RATING FLOOR at the
--     schema floor: a RATED row ⇔ its rated invoice line + rated_at
--     (rating happens ONLY against a priced plan line — an unrated
--     event QUEUES, never a guess; the W-327 rating engine consumes
--     the UNRATED queue). The RATED rows are terminal facts (D-03:
--     once rated, never re-rated — corrections are credit movements,
--     never edits); NO app-role DELETE (the 065 growth usage_events
--     grants class carried).
--   §2 contract_balances (TENANT-SCOPED, APPEND-ONLY — the D-03
--     fact-ledger law): the IFRS-15 derived register — the
--     recognized-vs-billed derivation over the schedules (the
--     contract asset recognized > billed · the contract liability
--     billed > recognized, the L2-14/L2-17 gap family), one row per
--     (contract, as_of) computation, the balance_kind shape CHECKs
--     (an ASSET row never carries billed > recognized — the
--     classification is the derivation's own fact), and the
--     computation stamp (computed_at + the basis snapshot jsonb —
--     WHICH schedules/invoices folded in, the W-328 writer's own
--     provenance). Rows land COMPLETE at birth (the 0262 actuarial-run
--     class: a computation row is a fact; re-computations are NEW
--     rows for NEW as_of dates, never edits); INSERT + SELECT only.
--     The 048 progress-certificate interface contract (D-15) is the
--     contract-asset derivation's own input contract — documented,
--     parallel-safe, never a blocker.
--
--   THE D-01 DISCLOSURE: the chain 268 → 269 · ENTITY_CATALOG 533 →
--   535 (TWO tables this slot; the phase's SEVEN together: 528 → 535)
--   · TENANT_TABLES_REGISTRY 495 → 497 this slot (→ 497 at the
--   phase) · the permissions drift 503 UNCHANGED this slot (the NINE
--   keys land in 0270) · ROUTE_PERMISSIONS 1,973 UNCHANGED
--   (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): the contract-balance
--   presentation entries (the G-93 shape) ride the EXISTING posting
--   engine at the W-328/W-329 writers; this register derives and
--   records, it never posts by itself.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. subscription_usage_events (D-02/D-07 — the metered usage
--    register: the service contract + the fee item (the metered
--    service), the quantity/unit pair, and the UNRATED/RATED ladder
--    with the rated-shape floor at the schema level: rating happens
--    ONLY against a priced plan line — an unrated event queues).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription_usage_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "contract_id" uuid NOT NULL,
  "fee_item_id" uuid NOT NULL,
  "occurred_at" timestamptz NOT NULL,
  "quantity" numeric(19,6) NOT NULL,
  "unit" varchar(20) NOT NULL,
  "rated_status" varchar(20) NOT NULL DEFAULT 'UNRATED',
  "rated_invoice_line_id" uuid,
  "rated_at" timestamptz,
  CONSTRAINT pk_subscription_usage_events PRIMARY KEY ("id"),
  CONSTRAINT uq_subscription_usage_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_subscription_usage_events_contract FOREIGN KEY ("contract_id", "tenant_id")
    REFERENCES "service_contracts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_subscription_usage_events_fee_item FOREIGN KEY ("fee_item_id", "tenant_id")
    REFERENCES "items" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_subscription_usage_events_rated_line FOREIGN KEY ("rated_invoice_line_id", "tenant_id")
    REFERENCES "sales_invoice_lines" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_subscription_usage_events_rated_status_values
    CHECK ("rated_status" IN ('UNRATED', 'RATED')),
  CONSTRAINT ck_subscription_usage_events_quantity_positive
    CHECK ("quantity" > 0),
  CONSTRAINT ck_subscription_usage_events_rated_shape
    CHECK (
      ("rated_status" = 'RATED') = (
        "rated_invoice_line_id" IS NOT NULL AND "rated_at" IS NOT NULL
      )
    )
);

--> statement-breakpoint
-- The rating rollup probe (the per-contract usage walk, time-ordered
-- — the scheduled invoice's own metered fold, W-327; the OA-06
-- budget row: the usage rating rollup).
CREATE INDEX IF NOT EXISTS ix_subscription_usage_events_tenant_contract_time
  ON "subscription_usage_events" ("tenant_id", "contract_id", "occurred_at");

--> statement-breakpoint
-- THE UNRATED QUEUE PROBE (D-07 — the metered rating floor's own
-- board: the unrated events awaiting a priced plan line; an unrated
-- event QUEUES, never a guess).
CREATE INDEX IF NOT EXISTS ix_subscription_usage_events_tenant_unrated
  ON "subscription_usage_events" ("tenant_id", "contract_id", "occurred_at")
  WHERE "rated_status" = 'UNRATED';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. contract_balances (D-03/D-15 — the append-only IFRS-15 derived
--    register: one row per (contract, as_of) computation, the
--    recognized/billed pair with the classification shape floors, and
--    the computation stamp; INSERT + SELECT only — a computation row
--    is a fact, re-computations are NEW rows for NEW as_of dates).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "contract_balances" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "contract_id" uuid NOT NULL,
  "obligation_schedule_id" uuid,
  "balance_kind" varchar(30) NOT NULL,
  "as_of" date NOT NULL,
  "period_key" varchar(10),
  "recognized_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "billed_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "balance_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "currency_code" varchar(3) NOT NULL,
  "computed_at" timestamptz NOT NULL DEFAULT now(),
  "computation" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_contract_balances PRIMARY KEY ("id"),
  CONSTRAINT uq_contract_balances_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_contract_balances_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_contract_balances_contract FOREIGN KEY ("contract_id", "tenant_id")
    REFERENCES "service_contracts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_contract_balances_obligation FOREIGN KEY ("obligation_schedule_id", "tenant_id")
    REFERENCES "allocation_schedules" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_contract_balances_kind_values
    CHECK ("balance_kind" IN ('CONTRACT_ASSET', 'CONTRACT_LIABILITY')),
  CONSTRAINT ck_contract_balances_amounts_nonnegative
    CHECK (
      "recognized_amount" >= 0 AND "billed_amount" >= 0 AND "balance_amount" >= 0
    ),
  CONSTRAINT ck_contract_balances_asset_shape
    CHECK (
      "balance_kind" <> 'CONTRACT_ASSET'
      OR ("recognized_amount" >= "billed_amount"
        AND "balance_amount" = "recognized_amount" - "billed_amount")
    ),
  CONSTRAINT ck_contract_balances_liability_shape
    CHECK (
      "balance_kind" <> 'CONTRACT_LIABILITY'
      OR ("billed_amount" >= "recognized_amount"
        AND "balance_amount" = "billed_amount" - "recognized_amount")
    )
);

--> statement-breakpoint
-- The derivation history fold probe (the contract's balance walk,
-- as_of-ordered — the contract-asset/liability register board + the
-- RPO disclosure's own source, W-328; the OA-06 budget row: the
-- contract-balance derivation join).
CREATE INDEX IF NOT EXISTS ix_contract_balances_tenant_contract_asof
  ON "contract_balances" ("tenant_id", "contract_id", "as_of");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law: BOTH registers are the tenant's
--    own billing/compliance data (the 0200 §2 precedent verbatim). NO
--    platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "subscription_usage_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "subscription_usage_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"subscription_usage_events"');
--> statement-breakpoint
ALTER TABLE "contract_balances" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "contract_balances" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"contract_balances"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'subscription_usage_events',
    'contract_balances'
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
-- 4. Grants — the standing house discipline (the 0249/0260 shape): the
--    usage register carries S/I/U (the UNRATED queue is the ingestion
--    + rating surface — the RATED state is terminal by the engine
--    law: once rated, never re-rated; corrections are credit
--    movements, never edits; NO app-role DELETE); the BALANCE
--    register carries INSERT + SELECT ONLY (the append-only fact
--    floor — a computation row is a fact; re-computations are NEW
--    rows for NEW as_of dates, the actuarial_runs class); read to
--    erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "subscription_usage_events", "contract_balances" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "subscription_usage_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "contract_balances" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "subscription_usage_events", "contract_balances" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "subscription_usage_events", "contract_balances" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "subscription_usage_events" IS 'PHASE-068 (W-319, T-01, D-02/D-07; CR-44): the subscription metered-usage register — the service contract + the fee item, the quantity/unit, and the UNRATED/RATED ladder (rating only against a priced plan line; unrated events queue, never a guess); named subscription_usage_events because usage_events is already the 065 growth telemetry register / سجل الاستخدام المقاس للاشتراكات: العقد والخدمة والكمية، والتقييم ضد بند مسعّر فقط، والمقيّم لا يعاد تقييمه';
--> statement-breakpoint
COMMENT ON TABLE "contract_balances" IS 'PHASE-068 (W-319, T-01, D-03/D-15; CR-44): the append-only IFRS-15 contract-balance derived register — one row per (contract, as_of) computation, the recognized-vs-billed pair with the classification shape floors (the contract asset recognized > billed · the contract liability billed > recognized), and the computation stamp; the 048 progress-certificate input contract documented / سجل أصول والتزامات العقود المشتق: صف لكل تاريخ، والمعترف به مقابل المفوتر، وختم الاحتساب بوثيقة المصدر';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 269)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
