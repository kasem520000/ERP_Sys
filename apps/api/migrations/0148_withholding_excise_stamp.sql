-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0148 · THE WITHHOLDING RULES + THE EXCISE POSITIONS + THE
-- STAMP DUTY REGISTERS (X-03 + X-04 + X-05): the rule-driven WHT
-- deduction at invoice posting (the rate per partner/jurisdiction/nature —
-- tenant-configured rules, never shipped facts) with the certificate
-- issuance per deduction and the WHT payable liability that ALWAYS
-- balances the deducted amounts (G-72) + the excise positions for
-- excise-tagged items + the stamp duty registers for stamped documents —
-- both feeding their declarations (the X-07 family).
--
--   §1 withholding_tax_rules: the tenant's own WHT rule set — the
--     jurisdiction + the nature + the optional per-partner override
--     (the most-specific rule wins: partner > jurisdiction+nature), the
--     rate as a percentage (the tax engine's own convention —
--     taxFromNet's /100), the effective window, the WHT payable
--     account (G-72's liability ledger face), the status ladder.
--   §2 withholding_certificates: the certificate per deduction — the
--     rule applied + the partner + the source document the deduction
--     rode + the amount deducted + the issue stamps; the certificate is
--     the evidence document the partner's filing consumes.
--   §3 excise_positions: the excise register — the excise-tagged items
--     with their rates + windows (the positions feed the EXCISE
--     declarations through the posted documents' own reads).
--   §4 stamp_duty_registers: the stamped-document classes — the ad
--     valorem (rate) OR fixed (amount) shape with the XOR law, the
--     windows; the register feeds the STAMP declarations.
--
--   THE D-02 DISCLOSURE: the chain 147 → 148 · ENTITY_CATALOG 389 → 393
--   (FOUR tables this slot) · the drift 380 unchanged (the keys land in
--   0152) · ROUTE_PERMISSIONS 1,333 unchanged.
--
--   Ledger-free by design (red line §6.3): the WHT deduction rides the
--   posting adapter's own seam (the invoice posting's tax extension —
--   never a parallel posting path); G-72's payable balance is the
--   purpose-mapped liability account's own figure.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The WHT rules (X-03 — tenant-configured, the most-specific wins).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "withholding_tax_rules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "rule_no" text NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  "nature" text NOT NULL,
  "partner_id" uuid,
  -- THE RATE (percentage — 5.0000 = 5%; the tax engine's own convention).
  "rate" numeric(7,4) NOT NULL,
  -- THE EFFECTIVE WINDOW (the boundary law — a rule applies inside its
  -- window; the resolver picks the most-specific live rule).
  "effective_from" date NOT NULL,
  "effective_to" date,
  -- THE WHT PAYABLE ACCOUNT (G-72's liability face — the purpose-mapped
  -- account the deduction credits).
  "account_id" uuid NOT NULL,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_withholding_tax_rules PRIMARY KEY ("id"),
  CONSTRAINT uq_withholding_tax_rules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_withholding_tax_rules_tenant_no UNIQUE ("tenant_id", "rule_no"),
  CONSTRAINT ck_withholding_tax_rules_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_withholding_tax_rules_rate_range
    CHECK ("rate" >= 0 AND "rate" <= 100),
  CONSTRAINT ck_withholding_tax_rules_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT fk_withholding_tax_rules_partner
    FOREIGN KEY ("partner_id", "tenant_id")
    REFERENCES "partners" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_withholding_tax_rules_account
    FOREIGN KEY ("account_id", "tenant_id")
    REFERENCES "accounts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_withholding_tax_rules_no_shape
    CHECK ("rule_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_withholding_tax_rules_nature_shape
    CHECK ("nature" ~ '^[A-Z_]{1,60}$'),
  CONSTRAINT ck_withholding_tax_rules_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- THE MOST-SPECIFIC LOOKUP (partner > jurisdiction+nature): the
-- resolver's own read face.
CREATE INDEX IF NOT EXISTS ix_withholding_tax_rules_tenant_lookup
  ON "withholding_tax_rules" ("tenant_id", "jurisdiction", "nature", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_withholding_tax_rules_tenant_partner
  ON "withholding_tax_rules" ("tenant_id", "partner_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The WHT certificates (X-03 — one per deduction, the evidence
--    document the partner's filing consumes).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "withholding_certificates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "certificate_no" text NOT NULL,
  "rule_id" uuid NOT NULL,
  "partner_id" uuid NOT NULL,
  -- THE SOURCE DOCUMENT the deduction rode (the invoice posting's own
  -- provenance — source_type + source_id, the ADR-0006 identity).
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "certificate_date" date NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  -- THE DEDUCTED AMOUNT (base currency — the engine's own figure).
  "amount_deducted" numeric(19,4) NOT NULL,
  -- THE JOURNAL LINK (the deduction's own liability entry — G-72's face).
  "journal_entry_id" uuid,
  "status" text NOT NULL DEFAULT 'ISSUED',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_withholding_certificates PRIMARY KEY ("id"),
  CONSTRAINT uq_withholding_certificates_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_withholding_certificates_tenant_no UNIQUE ("tenant_id", "certificate_no"),
  CONSTRAINT ck_withholding_certificates_status
    CHECK ("status" IN ('ISSUED', 'VOID')),
  CONSTRAINT ck_withholding_certificates_amount_positive
    CHECK ("amount_deducted" > 0),
  CONSTRAINT ck_withholding_certificates_source_shape
    CHECK ("source_type" ~ '^[a-z_]{1,40}$'),
  -- ONE CERTIFICATE PER DEDUCTION (the idempotence floor: the same
  -- source document never certificates twice through the same rule).
  CONSTRAINT uq_withholding_certificates_source_rule
    UNIQUE ("tenant_id", "source_type", "source_id", "rule_id"),
  CONSTRAINT fk_withholding_certificates_rule
    FOREIGN KEY ("rule_id", "tenant_id")
    REFERENCES "withholding_tax_rules" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_withholding_certificates_partner
    FOREIGN KEY ("partner_id", "tenant_id")
    REFERENCES "partners" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_withholding_certificates_journal
    FOREIGN KEY ("journal_entry_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_withholding_certificates_no_shape
    CHECK ("certificate_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_withholding_certificates_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_withholding_certificates_tenant_partner_date
  ON "withholding_certificates" ("tenant_id", "partner_id", "certificate_date");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_withholding_certificates_tenant_source
  ON "withholding_certificates" ("tenant_id", "source_type", "source_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The excise positions (X-04 — the excise-tagged items' register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "excise_positions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "position_no" text NOT NULL,
  "item_id" uuid NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  "rate" numeric(7,4) NOT NULL,
  "effective_from" date NOT NULL,
  "effective_to" date,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_excise_positions PRIMARY KEY ("id"),
  CONSTRAINT uq_excise_positions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_excise_positions_tenant_no UNIQUE ("tenant_id", "position_no"),
  -- ONE LIVE POSITION PER (item, jurisdiction): the resolver's own face.
  CONSTRAINT ck_excise_positions_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_excise_positions_rate_range
    CHECK ("rate" >= 0 AND "rate" <= 100),
  CONSTRAINT ck_excise_positions_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT fk_excise_positions_item
    FOREIGN KEY ("item_id", "tenant_id")
    REFERENCES "items" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_excise_positions_no_shape
    CHECK ("position_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_excise_positions_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_excise_positions_tenant_item_live
  ON "excise_positions" ("tenant_id", "item_id", "jurisdiction")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_excise_positions_tenant_status
  ON "excise_positions" ("tenant_id", "status", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The stamp duty registers (X-05 — the stamped-document classes).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "stamp_duty_registers" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "register_no" text NOT NULL,
  "document_kind" text NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  -- THE XOR LAW (the ad-valorem rate OR the fixed amount — never both,
  -- never neither): the stamp duty's two shapes.
  "rate" numeric(7,4),
  "fixed_amount" numeric(19,4),
  "effective_from" date NOT NULL,
  "effective_to" date,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_stamp_duty_registers PRIMARY KEY ("id"),
  CONSTRAINT uq_stamp_duty_registers_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_stamp_duty_registers_tenant_no UNIQUE ("tenant_id", "register_no"),
  CONSTRAINT ck_stamp_duty_registers_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  -- THE XOR LAW (the two shapes — exactly one).
  CONSTRAINT ck_stamp_duty_registers_shape_xor
    CHECK (
      ("rate" IS NOT NULL AND "fixed_amount" IS NULL)
      OR ("rate" IS NULL AND "fixed_amount" IS NOT NULL)
    ),
  CONSTRAINT ck_stamp_duty_registers_rate_range
    CHECK ("rate" IS NULL OR ("rate" >= 0 AND "rate" <= 100)),
  CONSTRAINT ck_stamp_duty_registers_fixed_positive
    CHECK ("fixed_amount" IS NULL OR "fixed_amount" > 0),
  CONSTRAINT ck_stamp_duty_registers_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  -- ONE LIVE REGISTER PER (document class, jurisdiction).
  CONSTRAINT ck_stamp_duty_registers_kind_shape
    CHECK ("document_kind" ~ '^[A-Z_]{1,60}$'),
  CONSTRAINT ck_stamp_duty_registers_no_shape
    CHECK ("register_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_stamp_duty_registers_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_stamp_duty_registers_tenant_kind_live
  ON "stamp_duty_registers" ("tenant_id", "document_kind", "jurisdiction")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over all four tables.
--> statement-breakpoint
ALTER TABLE "withholding_tax_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "withholding_tax_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"withholding_tax_rules"');
--> statement-breakpoint
ALTER TABLE "withholding_certificates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "withholding_certificates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"withholding_certificates"');
--> statement-breakpoint
ALTER TABLE "excise_positions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "excise_positions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"excise_positions"');
--> statement-breakpoint
ALTER TABLE "stamp_duty_registers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "stamp_duty_registers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"stamp_duty_registers"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'withholding_tax_rules', 'withholding_certificates',
    'excise_positions', 'stamp_duty_registers'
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
-- 6. Grants — the evidence discipline (no DELETE on any of the four).
--> statement-breakpoint
REVOKE ALL ON "withholding_tax_rules" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "withholding_tax_rules" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "withholding_tax_rules" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "withholding_tax_rules" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "withholding_certificates" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "withholding_certificates" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "withholding_certificates" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "withholding_certificates" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "excise_positions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "excise_positions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "excise_positions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "excise_positions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "stamp_duty_registers" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "stamp_duty_registers" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "stamp_duty_registers" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "stamp_duty_registers" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "withholding_tax_rules" IS 'PHASE-054 (W-67, T-01/T-05, X-03): the WHT rule set — the rate per partner/jurisdiction/nature, the most-specific rule wins, the deduction at invoice posting through the posting adapter''s own seam (G-72) / قواعد الاستقطاع من المنبع: النسبة لكل شريك أو ولاية أو طبيعة، والأخص يسبق، والاستقطاع عند ترحيل الفاتورة عبر واجهة المحرك نفسها';

--> statement-breakpoint
COMMENT ON TABLE "withholding_certificates" IS 'PHASE-054 (W-67, T-01/T-05, X-03): the certificate per deduction — the rule applied, the partner, the source document, the amount deducted (G-72''s evidence document) / شهادة الاستقطاع لكل خصم: القاعدة المطبقة والشريك والمستند والمبلغ المستقطع';

--> statement-breakpoint
COMMENT ON TABLE "excise_positions" IS 'PHASE-054 (W-67, T-01/T-06, X-04): the excise positions — the excise-tagged items'' register with rates + windows, feeding the excise declarations / مراكز الضريبة الانتقائية: سجل الأصناف الموسومة بنسبها وفتراتها، وتغذية إقراراتها';

--> statement-breakpoint
COMMENT ON TABLE "stamp_duty_registers" IS 'PHASE-054 (W-67, T-01/T-06, X-05): the stamp duty registers — the stamped-document classes with the ad-valorem-or-fixed XOR shape, feeding the stamp declarations / سجلات رسوم الدمغة: أصناف المستندات الموسومة بشكل النسبة أو المبلغ الثابت، وتغذية إقراراتها';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 148)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
