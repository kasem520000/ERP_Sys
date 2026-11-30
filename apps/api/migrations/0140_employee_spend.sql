-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0140 · THE EMPLOYEE-SPEND FAMILY (L1-07/L1-08/L1-09 — the
-- v3.1/CR-46 consolidation, D-13): the travel requests (the trip, the
-- dates, the BR-023 pre-approval routing — the bridged path, NOT a
-- trigger-registry member per the phase doc's own letter) + the
-- per-diem policies (destination × grade × day rates — TENANT DATA
-- with documented sources; NO fabricated rates, the BR-055 family
-- law) + the mileage rates (the effective-dated register) + the
-- corporate cards (the card register — holder, limit, currency, the
-- linked CARD-type cash account; the statement import rides the
-- bank_statements machinery at W-61).
--
--   §1 travel_requests: the trip register — the destination, the
--     purpose, the departure/return window, the estimated amount, the
--     approval lifecycle through the BR-023 policy machinery (the
--     vocabulary the expense claims' own engine uses), the advance
--     link (the custody document issued from treasury —
--     custody_kind TRAVEL_ADVANCE), the completion stamp.
--   §2 per_diem_policies: the destination × grade × day-rate table —
--     the effective-dated register with the MANDATORY documented
--     source (BR-055: the engine never invents a rate; an unresolvable
--     rate is a typed refusal, fail-closed).
--   §3 mileage_rates: the effective-dated per-kilometre register with
--     the same documented-source law.
--   §4 corporate_cards: the card register — the MASKED number only
--     (never a full PAN — the PCI floor), the holder (the employees
--     registry), the issuer, the limit, the currency, the linked
--     CARD-type cash account (the composite FK), the status ladder.
--
--   THE D-02 DISCLOSURE: the chain 139 → 140 · ENTITY_CATALOG 376 →
--   380 (FOUR tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the registers GATE and
--   RECORD; the claims engine posts.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The travel requests (L1-07 — the BR-023 bridged path).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "travel_requests" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "request_no" text NOT NULL,
  "employee_id" uuid NOT NULL,
  "destination" text NOT NULL,
  "destination_country" char(2),
  "purpose" text NOT NULL,
  "departure_date" date NOT NULL,
  "return_date" date NOT NULL,
  "estimated_amount" numeric(19, 4),
  "estimated_currency" varchar(3),
  "status" text NOT NULL DEFAULT 'DRAFT',
  "advance_custody_id" uuid,
  "completed_at" timestamptz,
  "note" text,
  CONSTRAINT pk_travel_requests PRIMARY KEY ("id"),
  CONSTRAINT uq_travel_requests_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_travel_requests_tenant_no UNIQUE ("tenant_id", "request_no"),
  -- THE BR-023 BRIDGED LIFECYCLE (D-13: the policy gates when NO chain
  -- exists — the 052 bridge's compatibility law; NOT a trigger-registry
  -- member per the phase doc's own letter).
  CONSTRAINT ck_travel_requests_status
    CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED')),
  -- THE WINDOW LAW: return on or after departure.
  CONSTRAINT ck_travel_requests_window
    CHECK ("return_date" >= "departure_date"),
  -- THE ESTIMATE PAIR LAW: both or neither.
  CONSTRAINT ck_travel_requests_estimate_shape
    CHECK (("estimated_amount" IS NULL) = ("estimated_currency" IS NULL)),
  CONSTRAINT ck_travel_requests_estimate_amount
    CHECK ("estimated_amount" IS NULL OR "estimated_amount" > 0),
  -- THE COMPLETION STAMP LAW.
  CONSTRAINT ck_travel_requests_completed_shape
    CHECK (("status" = 'COMPLETED') = ("completed_at" IS NOT NULL)),
  CONSTRAINT ck_travel_requests_no_shape
    CHECK ("request_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  -- THE TEXT SHAPES (the 2201B law: PostgreSQL regex repetition
  -- counts cap at 255 — the 500-bound rides length() with the
  -- no-newline class, never an invalid {1,500} repetition).
  CONSTRAINT ck_travel_requests_text_shapes
    CHECK ("destination" ~ '^[^\n\r\t]{1,200}$'
           AND length("purpose") BETWEEN 1 AND 500 AND "purpose" !~ '[\n\r\t]'),
  CONSTRAINT fk_travel_requests_employee
    FOREIGN KEY ("employee_id", "tenant_id")
    REFERENCES "employees" ("id", "tenant_id") ON DELETE RESTRICT,
  -- The advance link: the treasury-issued custody document (the
  -- TRAVEL_ADVANCE class) — same-tenant composite FK.
  CONSTRAINT fk_travel_requests_advance
    FOREIGN KEY ("advance_custody_id", "tenant_id")
    REFERENCES "custody_documents" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_travel_requests_tenant_employee_status
  ON "travel_requests" ("tenant_id", "employee_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_travel_requests_tenant_window
  ON "travel_requests" ("tenant_id", "departure_date", "return_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The per-diem policies (L1-07 — destination × grade × day rates;
--    TENANT DATA with documented sources — BR-055's own law).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "per_diem_policies" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "destination_country" char(2) NOT NULL,
  "grade" text NOT NULL,
  "daily_rate" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "effective_from" date NOT NULL,
  "effective_to" date,
  -- THE DOCUMENTED SOURCE (BR-055: no fabricated rates — the tenant's
  -- own citation: the HR policy document, the national table, the
  -- contract clause; NEVER a rate without its source).
  "source_document" text NOT NULL,
  "note" text,
  CONSTRAINT pk_per_diem_policies PRIMARY KEY ("id"),
  CONSTRAINT uq_per_diem_policies_id_tenant UNIQUE ("id", "tenant_id"),
  -- THE EFFECTIVE-DATED REGISTER: one rate per (destination, grade,
  -- effective_from).
  CONSTRAINT uq_per_diem_policies_tenant_axis
    UNIQUE ("tenant_id", "destination_country", "grade", "effective_from"),
  CONSTRAINT ck_per_diem_policies_rate
    CHECK ("daily_rate" > 0),
  -- THE WINDOW LAW: the open-ended row carries no effective_to.
  CONSTRAINT ck_per_diem_policies_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT ck_per_diem_policies_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_per_diem_policies_grade_shape
    CHECK ("grade" ~ '^[A-Za-z0-9_. -]{1,60}$'),
  CONSTRAINT ck_per_diem_policies_source_shape
    CHECK (length("source_document") BETWEEN 1 AND 500 AND "source_document" !~ '[\n\r\t]')
);

--> statement-breakpoint
-- The effective-dated lookup anchor (the settlement's rate resolution
-- at the claim date — the fold's own binary walk).
CREATE INDEX IF NOT EXISTS ix_per_diem_policies_tenant_axis
  ON "per_diem_policies" ("tenant_id", "destination_country", "grade", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The mileage rates (L1-08 — the effective-dated register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mileage_rates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "rate_per_km" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "effective_from" date NOT NULL,
  "effective_to" date,
  "vehicle_kind" text,
  "source_document" text NOT NULL,
  "note" text,
  CONSTRAINT pk_mileage_rates PRIMARY KEY ("id"),
  CONSTRAINT uq_mileage_rates_id_tenant UNIQUE ("id", "tenant_id"),
  -- THE EFFECTIVE-DATED REGISTER (the optional vehicle-kind axis: a
  -- NULL axis row is the default class — enforced as THE PARTIAL-UNIQUE
  -- PAIR below (one default-class row per effective date + one row per
  -- kind per date): the NULLs-are-distinct loophole of a plain
  -- composite UNIQUE is closed without NULLS NOT DISTINCT — the
  -- Drizzle-mirror parity law (0.45.4 carries no nullsNotDistinct
  -- builder; the pair is the platform's own pre-PG15 idiom).
  CONSTRAINT ck_mileage_rates_rate
    CHECK ("rate_per_km" > 0),
  CONSTRAINT ck_mileage_rates_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT ck_mileage_rates_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_mileage_rates_vehicle_kind_shape
    CHECK ("vehicle_kind" IS NULL OR "vehicle_kind" ~ '^[A-Za-z0-9_. -]{1,60}$'),
  CONSTRAINT ck_mileage_rates_source_shape
    CHECK (length("source_document") BETWEEN 1 AND 500 AND "source_document" !~ '[\n\r\t]')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_mileage_rates_tenant_effective
  ON "mileage_rates" ("tenant_id", "effective_from");
--> statement-breakpoint
-- THE AXIS PAIR (the partial uniques — the effective-dated register's
-- own structural face).
CREATE UNIQUE INDEX IF NOT EXISTS uq_mileage_rates_tenant_date_default
  ON "mileage_rates" ("tenant_id", "effective_from") WHERE "vehicle_kind" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_mileage_rates_tenant_date_kind
  ON "mileage_rates" ("tenant_id", "effective_from", "vehicle_kind") WHERE "vehicle_kind" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The corporate cards (L1-09 — the register; the statement import
--    rides the bank_statements machinery at W-61).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "corporate_cards" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  -- THE MASKED NUMBER ONLY (the PCI floor: never a full PAN — the
  -- masked tail is the register's own display key).
  "card_no_masked" text NOT NULL,
  "holder_employee_id" uuid NOT NULL,
  "issuer_bank" text NOT NULL,
  "limit_amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "expiry_month" text,
  "cash_account_id" uuid NOT NULL,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "note" text,
  CONSTRAINT pk_corporate_cards PRIMARY KEY ("id"),
  CONSTRAINT uq_corporate_cards_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_corporate_cards_tenant_masked UNIQUE ("tenant_id", "card_no_masked"),
  CONSTRAINT ck_corporate_cards_status
    CHECK ("status" IN ('ACTIVE', 'SUSPENDED', 'CANCELLED')),
  -- THE PCI FLOOR: the masked shape — 3+ mask characters + the 4-digit
  -- tail (the register's own display convention).
  CONSTRAINT ck_corporate_cards_masked_shape
    CHECK ("card_no_masked" ~ '^[*Xx]{3,}[0-9]{4}$'),
  CONSTRAINT ck_corporate_cards_limit
    CHECK ("limit_amount" > 0),
  CONSTRAINT ck_corporate_cards_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  -- The expiry month shape (YYYY-MM) when present.
  CONSTRAINT ck_corporate_cards_expiry_shape
    CHECK ("expiry_month" IS NULL OR "expiry_month" ~ '^2[0-9]{3}-(0[1-9]|1[0-2])$'),
  CONSTRAINT fk_corporate_cards_holder
    FOREIGN KEY ("holder_employee_id", "tenant_id")
    REFERENCES "employees" ("id", "tenant_id") ON DELETE RESTRICT,
  -- The linked CARD-type cash account (the register's own ledger face).
  CONSTRAINT fk_corporate_cards_cash_account
    FOREIGN KEY ("cash_account_id", "tenant_id")
    REFERENCES "cash_accounts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_corporate_cards_tenant_holder_status
  ON "corporate_cards" ("tenant_id", "holder_employee_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over the four tables.
--> statement-breakpoint
ALTER TABLE "travel_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "travel_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"travel_requests"');
--> statement-breakpoint
ALTER TABLE "per_diem_policies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "per_diem_policies" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"per_diem_policies"');
--> statement-breakpoint
ALTER TABLE "mileage_rates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "mileage_rates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"mileage_rates"');
--> statement-breakpoint
ALTER TABLE "corporate_cards" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "corporate_cards" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"corporate_cards"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['travel_requests', 'per_diem_policies', 'mileage_rates', 'corporate_cards'] LOOP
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
-- 6. Grants — the evidence discipline (the rate registers are audited
--    configuration: deactivation via effective dating, never deletion;
--    the requests and cards carry no DELETE either).
--> statement-breakpoint
REVOKE ALL ON "travel_requests" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "travel_requests" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "travel_requests" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "travel_requests" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "per_diem_policies" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "per_diem_policies" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "per_diem_policies" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "per_diem_policies" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "mileage_rates" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "mileage_rates" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "mileage_rates" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "mileage_rates" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "corporate_cards" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "corporate_cards" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "corporate_cards" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "corporate_cards" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "travel_requests" IS 'PHASE-053 (W-52, T-01, L1-07/D-13): the travel requests — the trip with its dates and pre-approval through the BR-023 policy machinery (the bridged path), linked to the treasury-issued travel advances / طلبات السفر: الرحلة بتواريخها والموافقة المسبقة عبر آلية BR-23، وترتبط بسلف السفر الصادرة من الخزينة';

--> statement-breakpoint
COMMENT ON TABLE "per_diem_policies" IS 'PHASE-053 (W-52, T-01, L1-07/D-13): the per-diem policies — destination × grade × day rates, tenant-defined with documented sources; no fabricated rates (BR-055) / سياسات البدلات اليومية: الوجهة والدرجة وأجر اليوم، بتعريف المستأجر مع مصادر موثقة، وبلا أي أجر مُختلق';

--> statement-breakpoint
COMMENT ON TABLE "mileage_rates" IS 'PHASE-053 (W-52, T-01, L1-08/D-13): the mileage rates — the effective-dated per-kilometre register with the documented-source law / أجور الميل: سجل الأجر لكل كيلومتر بتواريخ سريان مع قانون توثيق المصدر';

--> statement-breakpoint
COMMENT ON TABLE "corporate_cards" IS 'PHASE-053 (W-52, T-01, L1-09/D-13): the corporate-card register — the masked number (never a full PAN), the holder, the limit, the linked CARD-type cash account / سجل بطاقات الشركة: الرقم المقنَّع فقط، وحاملها وسقفها والحساب النقدي المرتبط بنوع بطاقة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 140)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
