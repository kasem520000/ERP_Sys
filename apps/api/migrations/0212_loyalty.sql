-- PHASE-061 (W-193 — T-01, dated 2026-12-12) ·
-- migration 0212 · THE LOYALTY CORE (CR-31 — the POS & Retail Depth
-- foundation's first slot; the master plan's D-02/D-03 shapes): the
-- loyalty program register (S-08: the earn rules — per-amount or
-- per-item — the tier ladder with thresholds, the expiry policy, the
-- valuation rate), the per-customer loyalty accounts, and the
-- append-only earn/redeem/expire/adjust ledger with the
-- source-document links (G-77's own substrate: earned = redeemed +
-- expired + outstanding per account, at every sweep).
--
--   §1 loyalty_programs: the per-tenant program register — the earn
--     rule (KIND: PER_AMOUNT — points per currency unit — or PER_ITEM
--     — points per unit sold; exactly one earn axis per program), the
--     tier ladder (the tiers jsonb array — the name + the threshold
--     points + the per-kind discount fields; evaluated at every earn),
--     the expiry policy (EXPIRY_DAYS from earn, nullable = points
--     never expire), the valuation rate (numeric 19,4 — the points →
--     currency policy the liability journals post at, the documented
--     rate policy the acceptance #3 reads), the soft active flag.
--   §2 loyalty_accounts: the per (tenant, partner, program) register
--     — exactly-one-Active enforced by the NULLS NOT DISTINCT natural
--     key (the 0201 campaign_members precedent); the tier + the
--     outstanding points are DERIVED reads (the ledger's fold), never
--     stored copies — the INV-043 no-cached-copies law.
--   §3 loyalty_transactions: the APPEND-ONLY ledger — kind (EARN |
--     REDEEM | EXPIRE | ADJUST), points (integer > 0), the
--     balance_after stamp (the per-account running balance, the G-77
--     probe's own evidence), the source-document links (source_type:
--     POS_SALE | INVOICE | SWEEP | ADMIN; source_id → the document),
--     the redemption's valuation (the currency value the liability
--     journal debits), the expiry sweep's batch stamp.
--   §4 THE LOYALTY PURPOSE MARKERS (the 0207 precedent — data-only
--     within the feature slot): 2197 LOYALTY_POINTS_LIABILITY (the
--     points liability the earn journals credit, the redemption legs
--     debit, the expiry sweep debits — G-77's GL shadow) · 5256
--     LOYALTY_EXPENSE (the earn journals' debit leg; the expiry sweep
--     credits back — the expense un-booked). Existing tenants map
--     once — fail-closed PURPOSE_NOT_MAPPED until then (the
--     CARD_RECEIVABLE DR-016-02 precedent); NEW tenants map at
--     provisioning (the provisionCoaTemplate reader extends at this
--     wave).
--
--   THE D-01 DISCLOSURE: the chain 211 → 212 · ENTITY_CATALOG 465 →
--   468 (THREE tables this slot; the three slots' +7 together: 465 →
--   472) · the permissions drift 454 unchanged (the FIVE keys land in
--   0215) · ROUTE_PERMISSIONS 1,693 unchanged (keys-seed-first — the
--   routes land with the service waves per the 0169 §3 precedent).
--
--   The posting engine, the RLS model, and the pg-boss engine are NOT
--   touched (the registers are ADDITIVE surfaces; the expiry sweep job
--   that DOES post rides pg-boss as the queue of record at its own
--   wave).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. loyalty_programs (D-02 — the program register: earn rules, tiers,
--    expiry policy, the valuation rate).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "loyalty_programs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "code" text NOT NULL,
  "earn_kind" text NOT NULL DEFAULT 'PER_AMOUNT',
  "earn_points_per_unit" numeric(19, 4) NOT NULL,
  "earn_unit_amount" numeric(19, 4) NOT NULL DEFAULT '1',
  "expiry_days" integer,
  "valuation_rate" numeric(19, 4) NOT NULL DEFAULT '0.01',
  "tiers" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_loyalty_programs PRIMARY KEY ("id"),
  CONSTRAINT uq_loyalty_programs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_loyalty_programs_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_loyalty_programs_earn_kind_values
    CHECK ("earn_kind" IN ('PER_AMOUNT', 'PER_ITEM')),
  CONSTRAINT ck_loyalty_programs_points_floor
    CHECK ("earn_points_per_unit" > 0),
  CONSTRAINT ck_loyalty_programs_unit_amount_floor
    CHECK ("earn_unit_amount" > 0),
  CONSTRAINT ck_loyalty_programs_expiry_floor
    CHECK ("expiry_days" IS NULL OR "expiry_days" > 0),
  CONSTRAINT ck_loyalty_programs_rate_floor
    CHECK ("valuation_rate" >= 0),
  CONSTRAINT ck_loyalty_programs_name_shape
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_loyalty_programs_code_shape
    CHECK (length("code") BETWEEN 1 AND 60),
  CONSTRAINT ck_loyalty_programs_tiers_shape
    CHECK (jsonb_typeof("tiers") = 'array')
);

--> statement-breakpoint
-- The admin console + the checkout probe: the tenant's programs in ONE scan.
CREATE INDEX IF NOT EXISTS ix_loyalty_programs_tenant_active
  ON "loyalty_programs" ("tenant_id", "is_active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. loyalty_accounts (D-02 — the per (partner, program) register; the
--    tier + outstanding points are DERIVED, never stored copies).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "loyalty_accounts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "program_id" uuid NOT NULL REFERENCES "loyalty_programs" ("id") ON DELETE RESTRICT,
  "partner_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE CASCADE,
  "enrolled_at" timestamptz NOT NULL DEFAULT now(),
  "enrolled_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_loyalty_accounts PRIMARY KEY ("id"),
  CONSTRAINT uq_loyalty_accounts_id_tenant UNIQUE ("id", "tenant_id"),
  -- NULLS NOT DISTINCT (the 0201 campaign_members precedent): the
  -- exactly-one-ACTIVE-account law per (tenant, partner, program) —
  -- a second ACTIVE enrollment of the same partner on the same
  -- program is a duplicate by shape, refused at the SQL floor.
  CONSTRAINT uq_loyalty_accounts_active UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "program_id", "partner_id", "status"),
  CONSTRAINT ck_loyalty_accounts_status_values
    CHECK ("status" IN ('ACTIVE', 'SUSPENDED'))
);

--> statement-breakpoint
-- The checkout probe: the partner's accounts by program.
CREATE INDEX IF NOT EXISTS ix_loyalty_accounts_tenant_partner
  ON "loyalty_accounts" ("tenant_id", "partner_id");
--> statement-breakpoint
-- The G-77 fold: the per-account ledger scan.
CREATE INDEX IF NOT EXISTS ix_loyalty_accounts_tenant_program
  ON "loyalty_accounts" ("tenant_id", "program_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. loyalty_transactions (D-02 — the append-only earn/redeem/expire
--    ledger with the source-document links; G-77's own substrate).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "loyalty_transactions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "account_id" uuid NOT NULL REFERENCES "loyalty_accounts" ("id") ON DELETE CASCADE,
  "program_id" uuid NOT NULL REFERENCES "loyalty_programs" ("id") ON DELETE RESTRICT,
  "partner_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "points" integer NOT NULL,
  "balance_after" integer NOT NULL,
  "source_type" text NOT NULL,
  "source_id" uuid,
  "valuation" numeric(19, 4),
  "earned_on" date,
  "expires_on" date,
  "sweep_batch_id" uuid,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_loyalty_transactions PRIMARY KEY ("id"),
  CONSTRAINT uq_loyalty_transactions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_loyalty_transactions_kind_values
    CHECK ("kind" IN ('EARN', 'REDEEM', 'EXPIRE', 'ADJUST')),
  CONSTRAINT ck_loyalty_transactions_points_floor
    CHECK ("points" > 0),
  CONSTRAINT ck_loyalty_transactions_balance_floor
    CHECK ("balance_after" >= 0),
  CONSTRAINT ck_loyalty_transactions_source_values
    CHECK ("source_type" IN ('POS_SALE', 'INVOICE', 'SWEEP', 'ADMIN')),
  CONSTRAINT ck_loyalty_transactions_earn_shape
    CHECK ("kind" <> 'EARN' OR ("source_type" IN ('POS_SALE', 'INVOICE', 'ADMIN') AND "earned_on" IS NOT NULL)),
  CONSTRAINT ck_loyalty_transactions_redeem_shape
    CHECK ("kind" <> 'REDEEM' OR ("source_type" IN ('POS_SALE', 'INVOICE') AND "valuation" IS NOT NULL)),
  CONSTRAINT ck_loyalty_transactions_expire_shape
    CHECK ("kind" <> 'EXPIRE' OR ("source_type" = 'SWEEP' AND "sweep_batch_id" IS NOT NULL))
);

--> statement-breakpoint
-- The G-77 fold's hot path: the account's ledger in ONE ordered scan
-- (the EXPLAIN budget row P1 — the OA-06 budget at the migration spec).
CREATE INDEX IF NOT EXISTS ix_loyalty_transactions_account_created
  ON "loyalty_transactions" ("tenant_id", "account_id", "created_at");
--> statement-breakpoint
-- The expiry sweep's scan: the unexpired EARN rows per tenant (the
-- oldest-first sweep order — the EXPLAIN budget row P2).
CREATE INDEX IF NOT EXISTS ix_loyalty_transactions_tenant_kind_expires
  ON "loyalty_transactions" ("tenant_id", "kind", "expires_on");
--> statement-breakpoint
-- The source-document probe: the sale's loyalty rows (the reversal + the
-- drill-through path).
CREATE INDEX IF NOT EXISTS ix_loyalty_transactions_source
  ON "loyalty_transactions" ("tenant_id", "source_type", "source_id");
--> statement-breakpoint
-- The partner drill: the customer's loyalty history across programs.
CREATE INDEX IF NOT EXISTS ix_loyalty_transactions_tenant_partner
  ON "loyalty_transactions" ("tenant_id", "partner_id", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE LOYALTY PURPOSE MARKERS (the 0207 commission-pair precedent:
--    additive rows; existing tenants map once — fail-closed
--    PURPOSE_NOT_MAPPED until then).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2197', 'Loyalty points liability', 'التزامات نقاط الولاء', 'LIABILITY', false, '2100', 'LOYALTY_POINTS_LIABILITY'),
  ('5256', 'Loyalty program expense', 'مصروف برنامج الولاء', 'EXPENSE', false, '5200', 'LOYALTY_EXPENSE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over the three registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "loyalty_programs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "loyalty_programs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"loyalty_programs"');
--> statement-breakpoint
ALTER TABLE "loyalty_accounts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "loyalty_accounts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"loyalty_accounts"');
--> statement-breakpoint
ALTER TABLE "loyalty_transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "loyalty_transactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"loyalty_transactions"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'loyalty_programs',
    'loyalty_accounts',
    'loyalty_transactions'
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
-- 6. Grants — the standing house discipline: full CRUD to erp_app for
--    the two registers; the LEDGER gets NO app-role DELETE (append-only
--    — the dunning_letters/outbound_messages ledger precedent); read to
--    erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "loyalty_programs", "loyalty_accounts", "loyalty_transactions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "loyalty_programs" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "loyalty_accounts" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "loyalty_transactions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "loyalty_programs", "loyalty_accounts", "loyalty_transactions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "loyalty_programs", "loyalty_accounts", "loyalty_transactions" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "loyalty_programs" IS 'PHASE-061 (W-193, T-01, D-02): the loyalty program register — the earn rules (per-amount or per-item), the tier ladder, the expiry policy, the valuation rate (the documented rate policy the liability journals post at) / سجل برامج الولاء: قواعد الكسب والمستويات وسياسة الانتهاء وسعر التقييم';
--> statement-breakpoint
COMMENT ON TABLE "loyalty_accounts" IS 'PHASE-061 (W-193, T-01, D-02): the per (partner, program) loyalty account — the tier and outstanding points are DERIVED reads (the ledger''s fold), never stored copies / حسابات ولاء العملاء لكل (شريك، برنامج) — المستوى والرصيد مشتقان من السجل ولا يُخزنان';
--> statement-breakpoint
COMMENT ON TABLE "loyalty_transactions" IS 'PHASE-061 (W-193, T-01, D-02): the append-only loyalty ledger — EARN/REDEEM/EXPIRE/ADJUST with the source-document links and the balance_after stamps; G-77''s own substrate (earned = redeemed + expired + outstanding per account) / سجل ولاء يُضاف إليه فقط: كسب واستبدال وانتهاء مع روابط المستندات وأرصدة متسلسلة — أساس الثابت الذهبي G-77';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 212)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
