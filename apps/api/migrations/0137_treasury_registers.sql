-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0137 · THE TREASURY REGISTERS (T-03/T-07/T-08/T-11, D-12):
-- the bank guarantees (issue/expiry/margin + the expiry-alert anchors
-- — the guarantees expiry sweep joins the standing isolates as the
-- EIGHTH from W-60) + the vault registers (the safes with custody
-- assignment) + the vault transactions (the multi-currency boxes —
-- balances per currency per box, the decimal discipline preserved
-- (ADR-0009); the movements ride the cash_movements source widening
-- at W-60, never a parallel ledger) + the employee custody documents
-- (the custody/advances issued from treasury with settlement against
-- the expense documents).
--
--   §1 bank_guarantees: the guarantee register — the bilingual type
--     vocabulary, the beneficiary, the issuer bank, the issue/expiry
--     window, the amount + currency + the margin held, the
--     ACTIVE|RELEASED|EXPIRED|CANCELLED status with the release
--     stamp law. The (tenant, expiry_date) index is the sweep's own
--     anchor (the 30/14/7/1 ladder precedent, W-60's writer).
--   §2 vault_registers: the safes — the code (uq per tenant), the
--     bilingual names, the custodian assignment (the employees
--     registry), the ACTIVE|CLOSED status.
--   §3 vault_transactions: the box movements — direction IN|OUT, the
--     per-currency amount + rate + base (the multi-currency law), the
--     value date, the source pair (the cash_movements source-widening
--     class — 'vault_transaction' joins the source vocabulary at
--     W-60's wiring), the memo pair.
--   §4 custody_documents: the employee custody/advances — the doc_no,
--     the employee (the employees registry's composite FK), the
--     magnitude + currency + rate, the issued date, the settled
--     magnitude (partial settlement grows it, the ceiling law), the
--     OPEN|SETTLED|CANCELLED status with the settlement floor.
--
--   THE D-02 DISCLOSURE: the chain 136 → 137 · ENTITY_CATALOG 369 →
--   373 (FOUR tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the registers GATE and
--   RECORD; the engine posts.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The bank guarantees (T-03 — issue/expiry/margin + the alerts).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "bank_guarantees" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "guarantee_no" text NOT NULL,
  "kind" text NOT NULL,
  "beneficiary" text NOT NULL,
  "issuer_bank" text NOT NULL,
  "issue_date" date NOT NULL,
  "expiry_date" date NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "amount" numeric(19, 4) NOT NULL,
  "margin_amount" numeric(19, 4) NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "released_at" timestamptz,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_bank_guarantees PRIMARY KEY ("id"),
  CONSTRAINT uq_bank_guarantees_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_bank_guarantees_tenant_no UNIQUE ("tenant_id", "guarantee_no"),
  CONSTRAINT ck_bank_guarantees_kind
    CHECK ("kind" IN ('BID', 'PERFORMANCE', 'ADVANCE_PAYMENT', 'CUSTOMS', 'WARRANTY', 'OTHER')),
  CONSTRAINT ck_bank_guarantees_status
    CHECK ("status" IN ('ACTIVE', 'RELEASED', 'EXPIRED', 'CANCELLED')),
  -- THE WINDOW LAW: expiry on or after issue.
  CONSTRAINT ck_bank_guarantees_window
    CHECK ("expiry_date" >= "issue_date"),
  -- THE MAGNITUDE LAW: the guarantee amount strictly positive; the
  -- margin non-negative (a marginless guarantee is legal).
  CONSTRAINT ck_bank_guarantees_amounts
    CHECK ("amount" > 0 AND "margin_amount" >= 0),
  CONSTRAINT ck_bank_guarantees_rate
    CHECK ("exchange_rate" > 0),
  -- THE RELEASE STAMP LAW: only a RELEASED guarantee carries its
  -- release stamp.
  CONSTRAINT ck_bank_guarantees_released_shape
    CHECK (("status" = 'RELEASED') = ("released_at" IS NOT NULL)),
  CONSTRAINT ck_bank_guarantees_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_bank_guarantees_no_shape
    CHECK ("guarantee_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$')
);

--> statement-breakpoint
-- The expiry sweep's own anchor (W-60's writer — the EIGHTH standing
-- isolate; the 30/14/7/1 ladder reads the ACTIVE rows by expiry).
CREATE INDEX IF NOT EXISTS ix_bank_guarantees_tenant_status_expiry
  ON "bank_guarantees" ("tenant_id", "status", "expiry_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The vault registers (T-07 — the safes with custody assignment).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vault_registers" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text NOT NULL,
  "location" text,
  "custodian_employee_id" uuid,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "note" text,
  CONSTRAINT pk_vault_registers PRIMARY KEY ("id"),
  CONSTRAINT uq_vault_registers_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_vault_registers_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_vault_registers_status
    CHECK ("status" IN ('ACTIVE', 'CLOSED')),
  CONSTRAINT ck_vault_registers_code_shape
    CHECK ("code" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_vault_registers_name_shape
    CHECK ("name" ~ '^[^\n\r\t]{1,200}$' AND "name_ar" ~ '^[^\n\r\t]{1,200}$'),
  CONSTRAINT fk_vault_registers_custodian
    FOREIGN KEY ("custodian_employee_id", "tenant_id")
    REFERENCES "employees" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_vault_registers_tenant_status
  ON "vault_registers" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The vault transactions (T-08 — the multi-currency boxes).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vault_transactions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "vault_id" uuid NOT NULL,
  "direction" text NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "base_amount" numeric(19, 4) NOT NULL,
  "value_date" date NOT NULL,
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "memo" text,
  "memo_ar" text,
  CONSTRAINT pk_vault_transactions PRIMARY KEY ("id"),
  CONSTRAINT uq_vault_transactions_id_tenant UNIQUE ("id", "tenant_id"),
  -- THE SOURCE-SIDE UNIQUENESS (the cash_movements INV-019 pattern):
  -- one movement row per (source, vault, direction) — the append-only
  -- discipline's own idempotence.
  CONSTRAINT uq_vault_transactions_source_side
    UNIQUE ("tenant_id", "source_type", "source_id", "vault_id", "direction"),
  CONSTRAINT ck_vault_transactions_direction
    CHECK ("direction" IN ('IN', 'OUT')),
  -- THE MAGNITUDE LAW (the decimal discipline preserved — ADR-0009's
  -- canonical scales).
  CONSTRAINT ck_vault_transactions_amount
    CHECK ("amount" > 0 AND "base_amount" > 0),
  CONSTRAINT ck_vault_transactions_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_vault_transactions_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_vault_transactions_source_shape
    CHECK ("source_type" ~ '^[a-z_]{2,40}$'),
  CONSTRAINT fk_vault_transactions_vault
    FOREIGN KEY ("vault_id", "tenant_id")
    REFERENCES "vault_registers" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_vault_transactions_tenant_vault_date
  ON "vault_transactions" ("tenant_id", "vault_id", "value_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_vault_transactions_tenant_source
  ON "vault_transactions" ("tenant_id", "source_type", "source_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The employee custody documents (T-11 — custody/advances from
--    treasury, settled against the expense documents).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "custody_documents" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "doc_no" text NOT NULL,
  "employee_id" uuid NOT NULL,
  "custody_kind" text NOT NULL DEFAULT 'CUSTODY',
  "issued_date" date NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "amount" numeric(19, 4) NOT NULL,
  "settled_amount" numeric(19, 4) NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'OPEN',
  "journal_entry_id" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_custody_documents PRIMARY KEY ("id"),
  CONSTRAINT uq_custody_documents_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_custody_documents_tenant_no UNIQUE ("tenant_id", "doc_no"),
  -- THE CUSTODY VOCABULARY: the plain custody (العهدة) vs the travel
  -- advance (the 038 supplier-advance pattern applied to employees —
  -- D-13's own class; the travel requests link their advances here).
  CONSTRAINT ck_custody_documents_kind
    CHECK ("custody_kind" IN ('CUSTODY', 'TRAVEL_ADVANCE')),
  CONSTRAINT ck_custody_documents_status
    CHECK ("status" IN ('OPEN', 'SETTLED', 'CANCELLED')),
  -- THE CEILING LAW: the settled magnitude never exceeds the issued
  -- magnitude (partial settlement grows it up to the ceiling).
  CONSTRAINT ck_custody_documents_settled_ceiling
    CHECK ("settled_amount" >= 0 AND "settled_amount" <= "amount"),
  -- THE SETTLEMENT FLOOR: a SETTLED document is settled IN FULL.
  CONSTRAINT ck_custody_documents_settled_shape
    CHECK ("status" <> 'SETTLED' OR ("settled_amount" = "amount" AND "journal_entry_id" IS NOT NULL)),
  CONSTRAINT ck_custody_documents_amount
    CHECK ("amount" > 0),
  CONSTRAINT ck_custody_documents_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_custody_documents_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_custody_documents_doc_no_shape
    CHECK ("doc_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_custody_documents_employee
    FOREIGN KEY ("employee_id", "tenant_id")
    REFERENCES "employees" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_custody_documents_tenant_employee_date
  ON "custody_documents" ("tenant_id", "employee_id", "issued_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_custody_documents_tenant_status_kind
  ON "custody_documents" ("tenant_id", "status", "custody_kind");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over the four tables.
--> statement-breakpoint
ALTER TABLE "bank_guarantees" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "bank_guarantees" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"bank_guarantees"');
--> statement-breakpoint
ALTER TABLE "vault_registers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "vault_registers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"vault_registers"');
--> statement-breakpoint
ALTER TABLE "vault_transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "vault_transactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"vault_transactions"');
--> statement-breakpoint
ALTER TABLE "custody_documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "custody_documents" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"custody_documents"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bank_guarantees', 'vault_registers', 'vault_transactions', 'custody_documents'] LOOP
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
-- 6. Grants — the evidence discipline (the registers GATE and RECORD;
--    no DELETE on any of the four).
--> statement-breakpoint
REVOKE ALL ON "bank_guarantees" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "bank_guarantees" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "bank_guarantees" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "bank_guarantees" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "vault_registers" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "vault_registers" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "vault_registers" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "vault_registers" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "vault_transactions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "vault_transactions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "vault_transactions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "vault_transactions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "custody_documents" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "custody_documents" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "custody_documents" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "custody_documents" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "bank_guarantees" IS 'PHASE-053 (W-52, T-01, T-03/D-12): the bank guarantees register — issue/expiry/margin tracking with the expiry alerts into the notifications system / سجل الضمانات البنكية: متابعة الإصدار والانتهاء والهامش مع تنبيهات الانتهاء';

--> statement-breakpoint
COMMENT ON TABLE "vault_registers" IS 'PHASE-053 (W-52, T-01, T-07/D-12): the vault registers — the safes with custody assignment / سجل الخزائن الحديدية: الخزائن مع منسوبي العهدة عليها';

--> statement-breakpoint
COMMENT ON TABLE "vault_transactions" IS 'PHASE-053 (W-52, T-01, T-08/D-12): the vault transactions — the multi-currency cash boxes'' IN/OUT movements with the decimal discipline preserved / حركات الخزائن: حركات الداخل والخارج للصناديق متعددة العملات مع الحفاظ على انضباط الكسور';

--> statement-breakpoint
COMMENT ON TABLE "custody_documents" IS 'PHASE-053 (W-52, T-01, T-11/D-12): the employee custody/advance documents — issued from treasury, settled against the expense documents, the travel advances riding the 038 pattern / مستندات عهد وسلف الموظفين: تصدر من الخزينة وتُسوّى مقابل مستندات المصروفات، وسلف السفر على نمط 038';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 137)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
