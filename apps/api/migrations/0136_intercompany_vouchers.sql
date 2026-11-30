-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0136 · THE INTERCOMPANY VOUCHERS (A-10, D-09, G-70) + THE
-- 0127 TRIGGER-REGISTRY WIDENING (D-10 — the owner's approval dispatch
-- §1a ruling (ج), 2026-11-30: «أصرّح بتوسيع سجل المحفزات في 0127 من
-- الأعضاء الأربعة المغلقة إلى السبعة، بإضافة الأعضاء الثلاثة:
-- fx_revaluation_run و partner_netting_document و intercompany_voucher
-- — وهذا تعديل صريح ومؤرخ مني لحكم (ج) في إذن إطلاق 052» — recorded
-- at §1a AND in DR-053-01; every doc type outside the governed set
-- keeps its existing behavior byte-identical — the legacy
-- approval-policy path stands for them, the bridge's compatibility
-- law).
--
--   §1 THE WIDENING (the 0123 DROP+ADD precedent's class; the
--     published 0127/0128 migrations NEVER touched — the constants
--     law): BOTH CHECK floors widen — the definitions register's
--     ck_workflow_definitions_trigger_entity AND the instances'
--     ck_workflow_instances_trigger_entity — from the closed FOUR to
--     the SEVEN members. The travel requests stay on the BR-023
--     policy machinery per the phase doc's own letter (the bridged
--     path) — NOT registry members.
--   §2 intercompany_vouchers: the PAIR REGISTER (the issuing tenant's
--     coordination record) — the voucher lifecycle DRAFT →
--     PENDING_APPROVAL → POSTED + CANCELLED (the trigger registry
--     member intercompany_voucher); the counterparty tenant reference;
--     the shared correlation key; the positive magnitude + the
--     mirrored figures' own base.
--   §3 intercompany_voucher_legs: the per-tenant legs — each leg row
--     is TENANT-LOCAL (its own tenant_id: the issuer's leg in the
--     issuing tenant, the counterparty's leg in the counterparty
--     tenant); the correlation key coordinates the pair (G-70:
--     mirrored and sign-inverted — the IC AP journal in one tenant,
--     the IC AR journal in the counterparty, posted as TWO independent
--     tenant-local postings; ZERO cross-tenant writes — the RLS
--     invariant preserved; the voucher reference on the counterparty's
--     leg is a BARE uuid, never a cross-tenant FK). Both legs post
--     ATOMICALLY at the pair level (the pair record's CAS — one leg
--     never orphans).
--
--   THE D-02 DISCLOSURE: the chain 135 → 136 · ENTITY_CATALOG 367 →
--   369 (TWO tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the voucher register GATES
--   and RECORDS; the engine posts — zero account purposes seeded (the
--   IC AP/IC AR mapping guidance is CHART_OF_ACCOUNTS' own doc plane,
--   W-66).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE TRIGGER-REGISTRY WIDENING (the ruling (ج) — 4 → 7, both
--    floors, the 0123 DROP+ADD precedent's class).
--> statement-breakpoint
ALTER TABLE "workflow_definitions"
  DROP CONSTRAINT IF EXISTS ck_workflow_definitions_trigger_entity;
--> statement-breakpoint
-- THE WIDENED REGISTRY (DR-053-01): the four exemplar members + the
-- three approval-gated treasury documents. Every doc type outside the
-- seven keeps its existing literal behavior.
ALTER TABLE "workflow_definitions"
  ADD CONSTRAINT ck_workflow_definitions_trigger_entity
    CHECK ("trigger_entity" IN (
      'manual_journal', 'purchase_order', 'change_order', 'duty_drawback_claim',
      'fx_revaluation_run', 'partner_netting_document', 'intercompany_voucher'
    ));
--> statement-breakpoint
ALTER TABLE "workflow_instances"
  DROP CONSTRAINT IF EXISTS ck_workflow_instances_trigger_entity;
--> statement-breakpoint
ALTER TABLE "workflow_instances"
  ADD CONSTRAINT ck_workflow_instances_trigger_entity
    CHECK ("trigger_entity" IN (
      'manual_journal', 'purchase_order', 'change_order', 'duty_drawback_claim',
      'fx_revaluation_run', 'partner_netting_document', 'intercompany_voucher'
    ));

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The pair register (D-09 — the issuing tenant's coordination record).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "intercompany_vouchers" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "voucher_no" text NOT NULL,
  "counterparty_tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  -- THE SHARED CORRELATION KEY: the pair's coordination anchor — both
  -- legs carry it; the CAS coordinates on it.
  "correlation_key" uuid NOT NULL,
  "entry_date" date NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "amount" numeric(19, 4) NOT NULL,
  "amount_base" numeric(19, 4) NOT NULL,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_intercompany_vouchers PRIMARY KEY ("id"),
  CONSTRAINT uq_intercompany_vouchers_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_intercompany_vouchers_tenant_no UNIQUE ("tenant_id", "voucher_no"),
  -- THE NO-SELF FLOOR: an intercompany voucher's counterparty is
  -- NEVER the issuing tenant itself.
  CONSTRAINT ck_intercompany_vouchers_no_self
    CHECK ("counterparty_tenant_id" <> "tenant_id"),
  -- THE LIFECYCLE (D-10's journal-class vocabulary; the approval gate
  -- binds the WorkflowGateway at W-57's wiring — both legs post only
  -- after the gate, atomically at the pair CAS).
  CONSTRAINT ck_intercompany_vouchers_status
    CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'CANCELLED')),
  -- THE MAGNITUDE LAW (the positive-magnitude discipline).
  CONSTRAINT ck_intercompany_vouchers_amount
    CHECK ("amount" > 0 AND "amount_base" > 0),
  CONSTRAINT ck_intercompany_vouchers_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_intercompany_vouchers_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_intercompany_vouchers_voucher_no_shape
    CHECK ("voucher_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_intercompany_vouchers_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_intercompany_vouchers_tenant_counterparty_date
  ON "intercompany_vouchers" ("tenant_id", "counterparty_tenant_id", "entry_date");
--> statement-breakpoint
-- The pair coordination anchor (the CAS's own lookup).
CREATE INDEX IF NOT EXISTS ix_intercompany_vouchers_tenant_correlation
  ON "intercompany_vouchers" ("tenant_id", "correlation_key");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The per-tenant legs (D-09/G-70 — TENANT-LOCAL rows; the
--    counterparty's voucher reference is a BARE uuid, never a
--    cross-tenant FK: ZERO cross-tenant writes is the invariant).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "intercompany_voucher_legs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  -- THE PAIR'S CORRELATION KEY (shared by both legs).
  "correlation_key" uuid NOT NULL,
  -- THE VOUCHER REFERENCE: the issuing tenant's voucher id — a BARE
  -- uuid on the counterparty's leg (no cross-tenant FK, ever); a
  -- composite FK is impossible by construction on the counterparty
  -- side and DELIBERATELY uniform here (the polymorphic-pointer
  -- pattern, the workflow instances' own shape).
  "voucher_id" uuid NOT NULL,
  "role" text NOT NULL,
  -- THE SUBLEDGER SIDE: IC AP on the issuing leg, IC AR on the
  -- counterparty leg (G-70's mirrored, sign-inverted pair).
  "side" text NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "amount_base" numeric(19, 4) NOT NULL,
  "direction" text NOT NULL,
  "status" text NOT NULL DEFAULT 'PENDING',
  "journal_entry_id" uuid,
  CONSTRAINT pk_intercompany_voucher_legs PRIMARY KEY ("id"),
  CONSTRAINT uq_intercompany_voucher_legs_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE LEG PER ROLE PER PAIR within a tenant.
  CONSTRAINT uq_intercompany_voucher_legs_tenant_pair_role
    UNIQUE ("tenant_id", "correlation_key", "role"),
  CONSTRAINT ck_intercompany_voucher_legs_role
    CHECK ("role" IN ('ISSUER', 'COUNTERPARTY')),
  CONSTRAINT ck_intercompany_voucher_legs_side
    CHECK ("side" IN ('IC_AP', 'IC_AR')),
  -- THE MIRROR LAW's structural face: the ISSUER leg carries IC AP;
  -- the COUNTERPARTY leg carries IC AR (the service's mirrored,
  -- sign-inverted derivation is the pure fold's own).
  CONSTRAINT ck_intercompany_voucher_legs_role_side
    CHECK (("role" = 'ISSUER' AND "side" = 'IC_AP')
           OR ("role" = 'COUNTERPARTY' AND "side" = 'IC_AR')),
  -- THE SIGN-INVERSION FACE: the two legs' directions are OPPOSITE —
  -- the direction is the leg's own DEBIT/CREDIT stamp (the magnitude
  -- discipline); the pairing check itself is the fold's.
  CONSTRAINT ck_intercompany_voucher_legs_direction
    CHECK ("direction" IN ('DEBIT', 'CREDIT')),
  CONSTRAINT ck_intercompany_voucher_legs_status
    CHECK ("status" IN ('PENDING', 'POSTED', 'CANCELLED')),
  -- THE POSTED FLOOR: a posted leg carries its journal (the leg's own
  -- tenant-local posting through the engine).
  CONSTRAINT ck_intercompany_voucher_legs_posted_shape
    CHECK (("status" = 'POSTED') = ("journal_entry_id" IS NOT NULL)),
  CONSTRAINT ck_intercompany_voucher_legs_amount
    CHECK ("amount" > 0 AND "amount_base" > 0)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_intercompany_voucher_legs_tenant_correlation
  ON "intercompany_voucher_legs" ("tenant_id", "correlation_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_intercompany_voucher_legs_tenant_status
  ON "intercompany_voucher_legs" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over both tables (the cross-tenant attack
--    test's own substrate — acceptance #1's dedicated arm at W-65).
--> statement-breakpoint
ALTER TABLE "intercompany_vouchers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "intercompany_vouchers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"intercompany_vouchers"');
--> statement-breakpoint
ALTER TABLE "intercompany_voucher_legs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "intercompany_voucher_legs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"intercompany_voucher_legs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['intercompany_vouchers', 'intercompany_voucher_legs'] LOOP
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
-- 5. Grants — the evidence discipline (no DELETE on either table).
--> statement-breakpoint
REVOKE ALL ON "intercompany_vouchers" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "intercompany_vouchers" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "intercompany_vouchers" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "intercompany_vouchers" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "intercompany_voucher_legs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "intercompany_voucher_legs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "intercompany_voucher_legs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "intercompany_voucher_legs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "intercompany_vouchers" IS 'PHASE-053 (W-52, T-01, A-10/D-09/G-70): the intercompany pair register — the issuing tenant''s coordination record with the counterparty reference and the shared correlation key; approval-gated; both legs post atomically at the pair CAS / سجل أزواج الإيصالات بين الشركات: سجل التنسيق لدى الجهة المُصدِرة مع مرجع الطرف المقابل والمفتاح المشترك؛ بموافقة؛ ويُرحَّل الساقان معاً ذرّياً';

--> statement-breakpoint
COMMENT ON TABLE "intercompany_voucher_legs" IS 'PHASE-053 (W-52, T-01, A-10/D-09/G-70): the per-tenant intercompany legs — tenant-local rows coordinated by the shared correlation key, mirrored and sign-inverted (IC AP in one tenant, IC AR in the counterparty), ZERO cross-tenant writes / ساقا الإيصال بين الشركات: صفوف محلية لكل مستأجر ينسقهما المفتاح المشترك، متطابقتان معكوستان، وبلا أي كتابة عابرة للمستأجرين';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 136)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
