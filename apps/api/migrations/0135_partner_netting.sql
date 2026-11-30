-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0135 · THE PARTNER NETTING (A-09, D-08, G-69): the AR/AP
-- offset register for dual-role partners (approval-gated — D-10's
-- second treasury document) + the PAIRED subledger applications on
-- both sides.
--
--   §1 partner_netting_documents: the document lifecycle DRAFT →
--     PENDING_APPROVAL → POSTED (the journal-class vocabulary; the
--     trigger registry member partner_netting_document, the 0136
--     widening) + CANCELLED; ONE currency per document (D-08's law:
--     the partner's settlement currency); the applied totals
--     (ar_applied / ap_applied — positive magnitudes) with G-69's own
--     structural floor AT POSTED (the applications' Σ AR = Σ AP = the
--     document's net figure); the posted journal reference.
--   §2 partner_netting_applications: the PAIRED applications — every
--     application row names its side (AR|AP), its open-item source
--     (the source_type/source_id pair — the sales/purchase documents'
--     own vocabulary, never a parallel one), its applied magnitude,
--     and its pair_key (the AR row and its AP counterpart share the
--     pair — one transaction, both sides, D-08's law); partial
--     application supported (the remaining balances age on — the
--     applied magnitude is the fold's own arithmetic, never the
--     document's whole figure); currency conversion at the document
--     rate with the FX difference riding the platform's realized-FX
--     account mapping (never a fabricated rate — the fold's typed
--     refusal); the period guards (both sides' open items in OPEN
--     periods — the typed PERIOD_CLOSED refusal, the service's own).
--
--   THE D-02 DISCLOSURE: the chain 134 → 135 · ENTITY_CATALOG 365 →
--   367 (TWO tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the netting register GATES
--   and RECORDS; the engine posts — zero account purposes seeded.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The netting document register (D-08/D-10 — approval-gated).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_netting_documents" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "doc_no" text NOT NULL,
  "partner_id" uuid NOT NULL,
  "entry_date" date NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  "status" text NOT NULL DEFAULT 'DRAFT',
  "ar_applied" numeric(19, 4) NOT NULL DEFAULT 0,
  "ap_applied" numeric(19, 4) NOT NULL DEFAULT 0,
  "journal_entry_id" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_partner_netting_documents PRIMARY KEY ("id"),
  CONSTRAINT uq_partner_netting_documents_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_partner_netting_documents_tenant_no UNIQUE ("tenant_id", "doc_no"),
  -- THE LIFECYCLE (D-10's journal-class vocabulary; the approval gate
  -- binds the WorkflowGateway at W-56's wiring).
  CONSTRAINT ck_partner_netting_documents_status
    CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'CANCELLED')),
  -- G-69's STRUCTURAL FLOOR AT POSTED: the applications sum to ZERO on
  -- both subledgers — the AR applications' Σ = the AP applications' Σ
  -- = the document's net figure (the paired-application law's own
  -- header face; the line-level pairing is the fold + the service's
  -- transactional pair insert).
  CONSTRAINT ck_partner_netting_documents_zero_sum
    CHECK ("status" <> 'POSTED' OR ("ar_applied" = "ap_applied" AND "ar_applied" > 0)),
  -- THE POSTED FLOOR: the posted document carries its journal.
  CONSTRAINT ck_partner_netting_documents_posted_shape
    CHECK ("status" <> 'POSTED' OR "journal_entry_id" IS NOT NULL),
  CONSTRAINT ck_partner_netting_documents_applied_shape
    CHECK ("ar_applied" >= 0 AND "ap_applied" >= 0),
  CONSTRAINT ck_partner_netting_documents_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_partner_netting_documents_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_partner_netting_documents_doc_no_shape
    CHECK ("doc_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_partner_netting_documents_partner
    FOREIGN KEY ("partner_id", "tenant_id")
    REFERENCES "partners" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_partner_netting_documents_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_partner_netting_documents_tenant_partner_date
  ON "partner_netting_documents" ("tenant_id", "partner_id", "entry_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_partner_netting_documents_tenant_status
  ON "partner_netting_documents" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The PAIRED applications (D-08 — both sides, one transaction).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_netting_applications" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "netting_doc_id" uuid NOT NULL,
  "side" text NOT NULL,
  -- THE OPEN-ITEM SOURCE (the documents' own vocabulary — the sales
  -- invoice / debit note class on AR; the purchase invoice / credit
  -- note class on AP; never a parallel vocabulary).
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "applied_amount" numeric(19, 4) NOT NULL,
  "applied_base" numeric(19, 4) NOT NULL,
  "exchange_rate" numeric(19, 8) NOT NULL DEFAULT '1',
  -- THE PAIR KEY: the AR application row and its AP counterpart share
  -- the pair — one transaction, both sides (D-08's law).
  "pair_key" uuid NOT NULL,
  CONSTRAINT pk_partner_netting_applications PRIMARY KEY ("id"),
  CONSTRAINT uq_partner_netting_applications_id_tenant UNIQUE ("id", "tenant_id"),
  -- No double-application of the same open item within ONE netting
  -- document (the same item may appear in LATER documents — the
  -- partial-application carry's own law).
  CONSTRAINT uq_partner_netting_applications_doc_source
    UNIQUE ("tenant_id", "netting_doc_id", "side", "source_type", "source_id"),
  CONSTRAINT ck_partner_netting_applications_side
    CHECK ("side" IN ('AR', 'AP')),
  -- THE MAGNITUDE LAW (the positive-magnitude discipline).
  CONSTRAINT ck_partner_netting_applications_amount
    CHECK ("applied_amount" > 0 AND "applied_base" > 0),
  CONSTRAINT ck_partner_netting_applications_rate
    CHECK ("exchange_rate" > 0),
  CONSTRAINT ck_partner_netting_applications_source_shape
    CHECK ("source_type" ~ '^[a-z_]{2,40}$'),
  CONSTRAINT fk_partner_netting_applications_doc
    FOREIGN KEY ("netting_doc_id", "tenant_id")
    REFERENCES "partner_netting_documents" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
-- THE PAIR COMPLETENESS INDEX: the fold's zero-sum walk reads a
-- document's applications grouped by side; the pair key's own both-
-- sides law (one AR row + one AP row per pair) is the service's
-- transactional insert — the fold computes and refuses, never repairs.
CREATE INDEX IF NOT EXISTS ix_partner_netting_applications_tenant_doc_side
  ON "partner_netting_applications" ("tenant_id", "netting_doc_id", "side");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_partner_netting_applications_tenant_source
  ON "partner_netting_applications" ("tenant_id", "source_type", "source_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "partner_netting_documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "partner_netting_documents" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"partner_netting_documents"');
--> statement-breakpoint
ALTER TABLE "partner_netting_applications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "partner_netting_applications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"partner_netting_applications"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['partner_netting_documents', 'partner_netting_applications'] LOOP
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
-- 4. Grants — the evidence discipline (no DELETE on either table).
--> statement-breakpoint
REVOKE ALL ON "partner_netting_documents" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_netting_documents" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "partner_netting_documents" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "partner_netting_documents" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "partner_netting_applications" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_netting_applications" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "partner_netting_applications" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "partner_netting_applications" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "partner_netting_documents" IS 'PHASE-053 (W-52, T-01, A-09/D-08/G-69): the AR/AP netting register for dual-role partners — approval-gated, one currency per document, the applications summing to zero on both subledges at POSTED / سجل مقاصة الذمم للطرف المزدوج: بموافقة، وعملة واحدة للمستند، وتطبيقات تجمع صفراً على الدفترين عند الترحيل';

--> statement-breakpoint
COMMENT ON TABLE "partner_netting_applications" IS 'PHASE-053 (W-52, T-01, A-09/D-08): the PAIRED subledger applications — the AR row and its AP counterpart share the pair key, one transaction, both sides, with partial application and the document-rate conversion / تطبيقات المقاصة المزدوجة: صف القبض وصف الدفع يشتركان بمفتاح الزوج في معاملة واحدة، مع التطبيق الجزئي والتحويل بسعر المستند';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 135)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
