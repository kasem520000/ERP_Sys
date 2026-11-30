-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0139 · THE CASH-ACCOUNTS BANKING COLUMNS (T-04) + THE
-- SPLIT-PAYMENT ALLOCMENTS (T-13): the IBAN/SWIFT/bank/branch/account
-- number family on cash_accounts (the additive column family — D-05's
-- second declared extension) + the split-tender allocations across
-- payment documents.
--
--   §1 THE cash_accounts EXTENSION: iban (the ISO-13616 shape, up to
--     34) · swift (the BIC shape — 8 or 11) · bank_name · branch_name
--     · bank_account_no — all nullable (a petty-cash box carries
--     none), the shapes CHECKed where the standard is closed.
--   §2 split_payment_allocments: the split-tender allocations — the
--     paying document (the receipts/payments/POS class via the
--     source_type/source_id pair), the tender vocabulary (CASH · CARD
--     · BANK_TRANSFER · CHEQUE · DIGITAL_WALLET · OTHER), the
--     cash-account composite FK (where the tender landed), the
--     per-currency magnitude + rate + base, the gateway/card
--     reference (the settlement statement's own join key — T-09/T-10's
--     reconciliation surface reads it at W-61).
--
--   THE D-02 DISCLOSURE: the chain 138 → 139 · ENTITY_CATALOG 375 →
--   376 (ONE table this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the allocments record the
--   tender split; the receipts/payments machinery posts.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE cash_accounts BANKING COLUMNS (T-04 — the additive family).
--> statement-breakpoint
ALTER TABLE "cash_accounts"
  ADD COLUMN IF NOT EXISTS "iban" text,
  ADD COLUMN IF NOT EXISTS "swift" text,
  ADD COLUMN IF NOT EXISTS "bank_name" text,
  ADD COLUMN IF NOT EXISTS "branch_name" text,
  ADD COLUMN IF NOT EXISTS "bank_account_no" text;

--> statement-breakpoint
-- The IBAN shape (ISO-13616: 2-letter country + 2 check digits + up to
-- 30 alphanumerics — the shallow floor; the deep validation is the
-- service's own).
ALTER TABLE "cash_accounts"
  ADD CONSTRAINT ck_cash_accounts_iban_shape
    CHECK ("iban" IS NULL OR "iban" ~ '^[A-Z]{2}[0-9A-Z]{10,33}$');
--> statement-breakpoint
-- The BIC/SWIFT shape (8 or 11 letters/digits — the standard's own
-- closed length pair).
ALTER TABLE "cash_accounts"
  ADD CONSTRAINT ck_cash_accounts_swift_shape
    CHECK ("swift" IS NULL OR "swift" ~ '^[A-Z]{6}[A-Z2-9][A-NP-Z0-9]([A-Z0-9]{3})?$');

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The split-payment allocments (T-13 — the split-tender allocations).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "split_payment_allocments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "tender" text NOT NULL,
  "cash_account_id" uuid NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "base_amount" numeric(19, 4) NOT NULL,
  "reference" text,
  "note" text,
  CONSTRAINT pk_split_payment_allocments PRIMARY KEY ("id"),
  CONSTRAINT uq_split_payment_allocments_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE ALLOCMENT PER (document, tender, account): the split's own
  -- structural face — the same tender to the same account within one
  -- document is one row.
  CONSTRAINT uq_split_payment_allocments_doc_tender_account
    UNIQUE ("tenant_id", "source_type", "source_id", "tender", "cash_account_id"),
  -- THE TENDER VOCABULARY (T-13's own class).
  CONSTRAINT ck_split_payment_allocments_tender
    CHECK ("tender" IN ('CASH', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'DIGITAL_WALLET', 'OTHER')),
  -- THE MAGNITUDE LAW.
  CONSTRAINT ck_split_payment_allocments_amount
    CHECK ("amount" > 0 AND "base_amount" > 0),
  CONSTRAINT ck_split_payment_allocments_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_split_payment_allocments_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_split_payment_allocments_source_shape
    CHECK ("source_type" ~ '^[a-z_]{2,40}$'),
  CONSTRAINT ck_split_payment_allocments_reference_shape
    CHECK ("reference" IS NULL OR "reference" ~ '^[A-Za-z0-9_.:/-]{1,120}$'),
  CONSTRAINT fk_split_payment_allocments_cash_account
    FOREIGN KEY ("cash_account_id", "tenant_id")
    REFERENCES "cash_accounts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_split_payment_allocments_tenant_source
  ON "split_payment_allocments" ("tenant_id", "source_type", "source_id");
--> statement-breakpoint
-- The settlement statement's own join key (the card/gateway batches
-- reconcile by the reference at W-61).
CREATE INDEX IF NOT EXISTS ix_split_payment_allocments_tenant_tender_reference
  ON "split_payment_allocments" ("tenant_id", "tender", "reference")
  WHERE "reference" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family.
--> statement-breakpoint
ALTER TABLE "split_payment_allocments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "split_payment_allocments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"split_payment_allocments"');
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', 'split_payment_allocments');
  EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', 'split_payment_allocments');
  EXECUTE format(
    'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id())', 'split_payment_allocments');
  EXECUTE format(
    'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', 'split_payment_allocments');
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. Grants — the evidence discipline (an allocment is the tender
--    split's own record: no DELETE).
--> statement-breakpoint
REVOKE ALL ON "split_payment_allocments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "split_payment_allocments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "split_payment_allocments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "split_payment_allocments" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "split_payment_allocments" IS 'PHASE-053 (W-52, T-01, T-13): the split-payment allocments — the tender allocations across paying documents with the card/gateway reference the settlement statements reconcile by / توزيع الدفعات المقسّمة: توزيع وسائل الدفع على المستندات مع مرجع البطاقة أو البوابة الذي تُسوّى عليه كشوف التسوية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 139)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
