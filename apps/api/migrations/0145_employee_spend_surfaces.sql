-- PHASE-053 (W-61 — T-11, dated 2026-12-03) ·
-- migration 0145 · THE EMPLOYEE-SPEND SURFACES (L1-07/L1-08/L1-09 — the
-- D-13 completion wave over the 0140 registers): the custody settlements
-- ledger (the 038 supplier-advance applications pattern applied to
-- employees) + the card-charge splits (the statement-line → expense-claim
-- splitting evidence) + the claims engine's mileage + travel-link
-- additive family + THE CARD account-type widening (the corporate cards'
-- linked account) + THE custody_document source widening (the custody
-- movements' ledger face).
--
--   §1 THE cash_accounts TYPE WIDENING: + 'CARD' (the union law — the
--     0144 precedent: the union of every member every migration has
--     EVER defined, never a single migration's list). A CARD-type
--     account is the corporate-card register's linked ledger face —
--     the card statements import onto it through the bank_statements
--     machinery (the W-61 widening at the service).
--   §2 THE cash_movements SOURCE WIDENING: + 'custody_document' (the
--     union 16 -> 17, WITH THE WRITER — the custody issue's OUT face
--     and the settlement/refund IN faces ride the REAL treasury path;
--     the uq_cash_movements_source_side idempotence holds by
--     construction: one movement row per (source, account, direction)).
--   §3 custody_settlements: the applications ledger — the 038 pattern's
--     own shape: one row per applied source ('expense' the posted
--     claims · 'refund' the employee's cash return), the applied
--     amount, the application's own journal, fail-closed on the
--     custody's ceiling (settled never exceeds issued — the 0137 floor).
--   §4 card_charge_splits: the statement-line → expense-claim split
--     evidence — ONE split per line (the partial unique), the
--     business/personal pair summing to the line's own magnitude (the
--     service law — the migration CHECKs the non-negative pair + the
--     not-both-zero floor), the created business claim's id.
--   §5 THE expenses ADDITIVE FAMILY (the claims engine's mileage kind
--     + the travel link): claim_kind (EXPENSE | MILEAGE — the default
--     EXPENSE keeps every standing row untouched), the travel-request
--     link (the settlement reconciliation's own join), the mileage
--     evidence columns (the distance + the resolved rate row + the
--     odometer pair + the vehicles registry link + the route
--     evidence), the kind↔evidence shape law, the odometer pair law.
--
--   THE D-02 DISCLOSURE (the standing law — the wave's own final
--   expected fingerprint): the chain 144 -> 145 · ENTITY_CATALOG
--   382 -> 384 (TWO tables this slot) · the permissions drift 380
--   unchanged (the W-61 routes bind the W-52-SEEDED
--   treasury.custody.manage + treasury.employee_spend.manage +
--   treasury.card_reconciliation.manage keys — no new key) ·
--   ROUTE_PERMISSIONS 1,294 -> 1,294 + n (the wave's own routes land
--   with the steps' controllers).
--
--   Ledger-free by design (red line §6.3): the registers GATE and
--   RECORD; the custody journals ride the ONE posting engine + the
--   cash_movements path — no new posting path, no parallel ledger.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE cash_accounts TYPE WIDENING (+ 'CARD' — the union law).
--> statement-breakpoint
ALTER TABLE "cash_accounts" DROP CONSTRAINT IF EXISTS ck_cash_accounts_type_values;
--> statement-breakpoint
ALTER TABLE "cash_accounts" ADD CONSTRAINT ck_cash_accounts_type_values CHECK (
  "type" IN ('CASH', 'BANK', 'PETTY', 'CARD')
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE cash_movements SOURCE WIDENING (the union 16 -> 17 — the 0144
--    shared-scope union law: the SIXTEEN of 0144 + 'custody_document').
--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT IF EXISTS ck_cash_movements_source_shape;
--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT ck_cash_movements_source_shape CHECK (
  "source_type" IN ('receipt', 'payment', 'cash_transfer', 'expense', 'shift_variance',
                    'sales_invoice', 'rep_settlement', 'note',
                    'payroll_payout', 'employee_loan', 'supplier_advance',
                    'return_authorization', 'letters_of_credit', 'lc_amendment', 'lc_fee',
                    'vault_transaction', 'custody_document')
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The custody settlements (T-11 — the 038 applications pattern applied
--    to employees: the posted claims + the refunds settle the custody).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "custody_settlements" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "custody_id" uuid NOT NULL,
  -- THE APPLICATION VOCABULARY: 'expense' the posted claim applied against
  -- the custody · 'refund' the employee's cash return of the unspent part.
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "applied_amount" numeric(19, 4) NOT NULL,
  "journal_entry_id" uuid,
  "applied_at" timestamptz NOT NULL DEFAULT now(),
  "applied_by" uuid,
  "note" text,
  CONSTRAINT pk_custody_settlements PRIMARY KEY ("id"),
  CONSTRAINT uq_custody_settlements_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE APPLICATION PER SOURCE (the 038 idempotence floor): the same
  -- claim/refund never applies twice to the same custody document.
  CONSTRAINT uq_custody_settlements_custody_source
    UNIQUE ("tenant_id", "custody_id", "source_type", "source_id"),
  CONSTRAINT ck_custody_settlements_source_type
    CHECK ("source_type" IN ('expense', 'refund')),
  CONSTRAINT ck_custody_settlements_amount
    CHECK ("applied_amount" > 0),
  CONSTRAINT ck_custody_settlements_note_shape
    CHECK ("note" IS NULL OR (length("note") BETWEEN 1 AND 500 AND "note" !~ '[\n\r\t]')),
  CONSTRAINT fk_custody_settlements_custody
    FOREIGN KEY ("custody_id", "tenant_id")
    REFERENCES "custody_documents" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_custody_settlements_tenant_custody_date
  ON "custody_settlements" ("tenant_id", "custody_id", "applied_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_custody_settlements_tenant_source
  ON "custody_settlements" ("tenant_id", "source_type", "source_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The card-charge splits (the statement-line → expense-claim splitting
--    evidence — the business/personal pair + the created claim).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "card_charge_splits" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "statement_line_id" uuid NOT NULL,
  "card_id" uuid NOT NULL,
  "business_amount" numeric(19, 4) NOT NULL,
  "personal_amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "business_base_amount" numeric(19, 4) NOT NULL,
  "personal_base_amount" numeric(19, 4) NOT NULL,
  "expense_claim_id" uuid NOT NULL,
  "split_at" timestamptz NOT NULL DEFAULT now(),
  "note" text,
  CONSTRAINT pk_card_charge_splits PRIMARY KEY ("id"),
  CONSTRAINT uq_card_charge_splits_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE SPLIT PER LINE (the partial-unique floor: a line splits once).
  CONSTRAINT uq_card_charge_splits_tenant_line UNIQUE ("tenant_id", "statement_line_id"),
  -- THE NON-NEGATIVE PAIR + the not-both-zero floor (the pair sums to the
  -- line's own magnitude — the service law; the migration is the backstop).
  CONSTRAINT ck_card_charge_splits_amounts
    CHECK ("business_amount" >= 0 AND "personal_amount" >= 0
           AND "business_amount" + "personal_amount" > 0),
  CONSTRAINT ck_card_charge_splits_base_amounts
    CHECK ("business_base_amount" >= 0 AND "personal_base_amount" >= 0),
  CONSTRAINT ck_card_charge_splits_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_card_charge_splits_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_card_charge_splits_note_shape
    CHECK ("note" IS NULL OR (length("note") BETWEEN 1 AND 500 AND "note" !~ '[\n\r\t]')),
  -- The line (single-column FK — bank_statement_lines carries no composite
  -- unique; the RLS wall + the service's tenant-scoped read are the floor).
  CONSTRAINT fk_card_charge_splits_line
    FOREIGN KEY ("statement_line_id") REFERENCES "bank_statement_lines" ("id") ON DELETE RESTRICT,
  -- The card (the composite tenant law).
  CONSTRAINT fk_card_charge_splits_card
    FOREIGN KEY ("card_id", "tenant_id")
    REFERENCES "corporate_cards" ("id", "tenant_id") ON DELETE RESTRICT,
  -- The created business claim.
  CONSTRAINT fk_card_charge_splits_claim
    FOREIGN KEY ("expense_claim_id") REFERENCES "expenses" ("id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_card_charge_splits_tenant_card_date
  ON "card_charge_splits" ("tenant_id", "card_id", "split_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_card_charge_splits_tenant_claim
  ON "card_charge_splits" ("tenant_id", "expense_claim_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. THE expenses ADDITIVE FAMILY (the mileage kind + the travel link —
--    every standing row keeps its shape: the default EXPENSE kind).
--> statement-breakpoint
ALTER TABLE "expenses"
  ADD COLUMN IF NOT EXISTS "claim_kind" text NOT NULL DEFAULT 'EXPENSE',
  ADD COLUMN IF NOT EXISTS "travel_request_id" uuid,
  ADD COLUMN IF NOT EXISTS "distance_km" numeric(12, 1),
  ADD COLUMN IF NOT EXISTS "mileage_rate_id" uuid,
  ADD COLUMN IF NOT EXISTS "odometer_start" numeric(12, 1),
  ADD COLUMN IF NOT EXISTS "odometer_end" numeric(12, 1),
  ADD COLUMN IF NOT EXISTS "vehicle_id" uuid,
  ADD COLUMN IF NOT EXISTS "route_evidence" text;

--> statement-breakpoint
-- THE KIND VOCABULARY + THE KIND↔EVIDENCE SHAPE LAW (a MILEAGE claim
-- carries its distance + its resolved rate row; an EXPENSE claim carries
-- neither) + THE ODOMETER PAIR LAW (both or neither; end >= start).
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS ck_expenses_claim_kind;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT ck_expenses_claim_kind CHECK (
  "claim_kind" IN ('EXPENSE', 'MILEAGE')
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS ck_expenses_mileage_shape;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT ck_expenses_mileage_shape CHECK (
  (("claim_kind" = 'MILEAGE') = ("distance_km" IS NOT NULL))
  AND (("claim_kind" = 'MILEAGE') = ("mileage_rate_id" IS NOT NULL))
  AND ("distance_km" IS NULL OR "distance_km" > 0)
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS ck_expenses_odometer_pair;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT ck_expenses_odometer_pair CHECK (
  (("odometer_start" IS NULL) = ("odometer_end" IS NULL))
  AND ("odometer_end" IS NULL OR "odometer_start" IS NULL OR "odometer_end" >= "odometer_start")
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS ck_expenses_route_evidence_shape;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT ck_expenses_route_evidence_shape CHECK (
  "route_evidence" IS NULL OR (length("route_evidence") BETWEEN 1 AND 500 AND "route_evidence" !~ '[\n\r\t]')
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS fk_expenses_travel_request;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT fk_expenses_travel_request
  FOREIGN KEY ("travel_request_id", "tenant_id")
  REFERENCES "travel_requests" ("id", "tenant_id") ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS fk_expenses_mileage_rate;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT fk_expenses_mileage_rate
  FOREIGN KEY ("mileage_rate_id", "tenant_id")
  REFERENCES "mileage_rates" ("id", "tenant_id") ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS fk_expenses_vehicle;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT fk_expenses_vehicle
  FOREIGN KEY ("vehicle_id", "tenant_id")
  REFERENCES "vehicles" ("id", "tenant_id") ON DELETE RESTRICT;

--> statement-breakpoint
-- THE SETTLEMENT RECONCILIATION'S OWN JOIN (the claims linked to a trip).
CREATE INDEX IF NOT EXISTS ix_expenses_tenant_travel_request
  ON "expenses" ("tenant_id", "travel_request_id")
  WHERE "travel_request_id" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the A1–A10 family over the two new tables.
--> statement-breakpoint
ALTER TABLE "custody_settlements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "custody_settlements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"custody_settlements"');
--> statement-breakpoint
ALTER TABLE "card_charge_splits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "card_charge_splits" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"card_charge_splits"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['custody_settlements', 'card_charge_splits'] LOOP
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
-- 7. Grants — the evidence discipline (the applications ledger + the
--    splits are ledger-adjacent records: no DELETE).
--> statement-breakpoint
REVOKE ALL ON "custody_settlements" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "custody_settlements" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "custody_settlements" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "custody_settlements" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "card_charge_splits" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "card_charge_splits" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "card_charge_splits" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "card_charge_splits" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "custody_settlements" IS 'PHASE-053 (W-61, T-11, D-13): the custody settlements — the 038 applications pattern applied to employees: the posted claims and the refunds settle the custody, one application per source, the ceiling law the 0137 floor / تسويات العُهد: نمط تسويات الدفعات المقدمة مطبقًا على الموظفين — المطالبات المرحّلة والمرتجعات تسوّي العهدة، تسوية واحدة لكل مصدر، وسقف التسوية قانون أرضية 0137';

--> statement-breakpoint
COMMENT ON TABLE "card_charge_splits" IS 'PHASE-053 (W-61, T-11, D-13): the card-charge splits — the statement-line → expense-claim splitting evidence with the business/personal pair and the created claim / تقسيمات رسوم البطاقات: دليل تقسيم سطور كشف البطاقة إلى مطالبة مصروفات، مع الزوج التجاري/الشخصي والمطالبة المنشأة';

--> statement-breakpoint
COMMENT ON COLUMN "expenses"."claim_kind" IS 'PHASE-053 (W-61, D-13): the claims engine''s kind — EXPENSE the standing class · MILEAGE the distance × rate class (the evidence columns carry the shape) / نوع المطالبة: مصروف أو ميل — المسافة مضروبة في الأجر المسجل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 145)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
