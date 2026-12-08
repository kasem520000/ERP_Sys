-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0183 · THE GOVERNANCE-PRIVACY TABLES (CR-28 — the Enterprise
-- Identity & Governance foundation's second slot; the master plan's
-- D-11/D-12/D-13 shapes): the GDPR/CCPA data-subject-request register (the
-- intake → verification → fulfillment workflows with the SLA clocks and the
-- full audit trail — the erase fulfillment is ANONYMIZATION, never
-- deletion, INV-042's own letter), the consent records (the marketing
-- consent per partner contact — purpose, channel, granted/withdrawn
-- timestamps, evidence source; the PHASE-041 channel sends perform the
-- suppression check against it), and the retention policies (per entity
-- class, period, action ANONYMIZE | PURGE — PURGE applies ONLY to
-- non-journal-bearing classes, pinned at the validation seam; the
-- legal-hold override with its supremacy law).
--
--   §1 data_subject_requests: the DSR register — the request_no (DSR-
--     shape), the subject axis (PARTNER_CONTACT | EMPLOYEE | USER with
--     the polymorphic subject_ref — the resolution is the service's own
--     typed validation), the request type (ACCESS | ERASE | PORTABILITY
--     | RECTIFICATION), the status ladder (INTAKE → VERIFIED →
--     IN_PROGRESS → FULFILLED | REJECTED | WITHDRAWN — every transition
--     audited), the SLA clocks (received_at, verified_at, due_at,
--     fulfilled_at — the honest window display), the identity-verified
--     floor (fulfillment requires verification), the legal-hold flag
--     (a held subject's erase is blocked and the block is recorded —
--     INV-042's supremacy), and the anonymization evidence jsonb.
--   §2 consent_records: the consent register — per partner contact (the
--     composite FK → partner_contacts, the marketing axis), the purpose +
--     the channel (EMAIL | WHATSAPP | SMS — the 041 channel set), the
--     granted/withdrawn timestamps (a withdrawn consent is frozen
--     evidence, never a deleted row), the evidence source. UNIQUE
--     (tenant, contact, purpose, channel) — the idempotent upsert
--     REPLACES its own record.
--   §3 retention_policies: the retention register — the entity class
--     (the closed catalog the service validates against the retention-
--     eligible classes), the period (months), the action (ANONYMIZE |
--     PURGE — the journal-bearing classes are pinned to ANONYMIZE at the
--     validation seam, a typed rejection on PURGE — INV-042), the
--     legal-hold flag (a hold blocks BOTH actions and the block is
--     recorded), the dry-run evidence, the last-run counts.
--
--   THE D-02/D-03 DISCLOSURE: the chain 182 → 183 · ENTITY_CATALOG 424 →
--   427 (THREE tables this slot) · the permissions drift 416 unchanged
--   (the FIFTEEN keys land in 0187) · ROUTE_PERMISSIONS 1,473 unchanged.
--
--   NO journal contact, NO ledger, NO posting-engine touch — the privacy
--   registers GATE and RECORD; the anonymization writes through the
--   owning modules' own columns (INV-042's letter: the postings + the
--   balances survive, the PII scrubs).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The data-subject requests (the GDPR/CCPA register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "data_subject_requests" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "request_no" text NOT NULL,
  "subject_type" text NOT NULL,
  "subject_ref" uuid NOT NULL,
  "subject_email" text,
  "request_type" text NOT NULL,
  "status" text NOT NULL DEFAULT 'INTAKE',
  "identity_verified" boolean NOT NULL DEFAULT false,
  "legal_hold" boolean NOT NULL DEFAULT false,
  "received_at" timestamptz NOT NULL DEFAULT now(),
  "verified_at" timestamptz,
  "due_at" timestamptz,
  "fulfilled_at" timestamptz,
  "handler_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "export_artifact" jsonb,
  "anonymization_evidence" jsonb,
  "notes" text,
  CONSTRAINT pk_data_subject_requests PRIMARY KEY ("id"),
  CONSTRAINT uq_data_subject_requests_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_data_subject_requests_tenant_no UNIQUE ("tenant_id", "request_no"),
  CONSTRAINT ck_data_subject_requests_no_shape
    CHECK ("request_no" ~ '^DSR-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_data_subject_requests_subject_values
    CHECK ("subject_type" IN ('PARTNER_CONTACT', 'EMPLOYEE', 'USER')),
  CONSTRAINT ck_data_subject_requests_type_values
    CHECK ("request_type" IN ('ACCESS', 'ERASE', 'PORTABILITY', 'RECTIFICATION')),
  CONSTRAINT ck_data_subject_requests_status_values
    CHECK ("status" IN ('INTAKE', 'VERIFIED', 'IN_PROGRESS', 'FULFILLED', 'REJECTED', 'WITHDRAWN')),
  CONSTRAINT ck_data_subject_requests_clock_order
    CHECK (
      ("verified_at" IS NULL OR "verified_at" >= "received_at")
      AND ("fulfilled_at" IS NULL OR "fulfilled_at" >= "received_at")
      AND ("due_at" IS NULL OR "due_at" > "received_at")
    ),
  CONSTRAINT ck_data_subject_requests_fulfilled_shape
    CHECK ("status" <> 'FULFILLED' OR ("identity_verified" AND "fulfilled_at" IS NOT NULL)),
  CONSTRAINT ck_data_subject_requests_verified_shape
    CHECK ("status" NOT IN ('VERIFIED', 'IN_PROGRESS', 'FULFILLED') OR "identity_verified"),
  CONSTRAINT ck_data_subject_requests_export_shape
    CHECK ("export_artifact" IS NULL OR jsonb_typeof("export_artifact") = 'object'),
  CONSTRAINT ck_data_subject_requests_anonymization_shape
    CHECK ("anonymization_evidence" IS NULL OR jsonb_typeof("anonymization_evidence") = 'object')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_data_subject_requests_tenant_status
  ON "data_subject_requests" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_data_subject_requests_tenant_due
  ON "data_subject_requests" ("tenant_id", "due_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The consent records (the marketing-consent register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "consent_records" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "partner_contact_id" uuid NOT NULL,
  "purpose" text NOT NULL,
  "channel" text NOT NULL,
  "granted_at" timestamptz NOT NULL,
  "withdrawn_at" timestamptz,
  "evidence_source" text,
  "notes" text,
  CONSTRAINT pk_consent_records PRIMARY KEY ("id"),
  CONSTRAINT uq_consent_records_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_consent_records_tenant_contact_purpose_channel
    UNIQUE ("tenant_id", "partner_contact_id", "purpose", "channel"),
  CONSTRAINT ck_consent_records_purpose_shape
    CHECK ("purpose" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_consent_records_channel_values
    CHECK ("channel" IN ('EMAIL', 'WHATSAPP', 'SMS')),
  CONSTRAINT ck_consent_records_withdrawal_order
    CHECK ("withdrawn_at" IS NULL OR "withdrawn_at" >= "granted_at"),
  CONSTRAINT ck_consent_records_evidence_length
    CHECK ("evidence_source" IS NULL OR length("evidence_source") BETWEEN 1 AND 500),
  CONSTRAINT fk_consent_records_partner_contact
    FOREIGN KEY ("partner_contact_id", "tenant_id")
    REFERENCES "partner_contacts" ("id", "tenant_id") ON DELETE CASCADE
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_consent_records_tenant_contact
  ON "consent_records" ("tenant_id", "partner_contact_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The retention policies (the entity-class retention register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "retention_policies" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "policy_no" text NOT NULL,
  "entity_class" text NOT NULL,
  "period_months" integer NOT NULL,
  "action" text NOT NULL,
  "legal_hold" boolean NOT NULL DEFAULT false,
  "active" boolean NOT NULL DEFAULT true,
  "last_run_at" timestamptz,
  "last_run_counts" jsonb,
  "last_dry_run_at" timestamptz,
  "last_dry_run_counts" jsonb,
  "notes" text,
  CONSTRAINT pk_retention_policies PRIMARY KEY ("id"),
  CONSTRAINT uq_retention_policies_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_retention_policies_tenant_no UNIQUE ("tenant_id", "policy_no"),
  CONSTRAINT uq_retention_policies_tenant_class
    UNIQUE ("tenant_id", "entity_class"),
  CONSTRAINT ck_retention_policies_no_shape
    CHECK ("policy_no" ~ '^RP-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_retention_policies_class_shape
    CHECK ("entity_class" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_retention_policies_period_floor
    CHECK ("period_months" >= 1),
  CONSTRAINT ck_retention_policies_action_values
    CHECK ("action" IN ('ANONYMIZE', 'PURGE')),
  CONSTRAINT ck_retention_policies_counts_shape
    CHECK (
      ("last_run_counts" IS NULL OR jsonb_typeof("last_run_counts") = 'object')
      AND ("last_dry_run_counts" IS NULL OR jsonb_typeof("last_dry_run_counts") = 'object')
    )
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_retention_policies_tenant_active
  ON "retention_policies" ("tenant_id", "active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over all three tables.
--> statement-breakpoint
ALTER TABLE "data_subject_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "data_subject_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"data_subject_requests"');
--> statement-breakpoint
ALTER TABLE "consent_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "consent_records" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"consent_records"');
--> statement-breakpoint
ALTER TABLE "retention_policies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "retention_policies" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"retention_policies"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'data_subject_requests', 'consent_records', 'retention_policies'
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
-- 6. Grants — the privacy-evidence discipline: the DSR register and the
--    consent register are COMPLIANCE EVIDENCE (UPDATE-only — a withdrawn
--    consent, a fulfilled request, a blocked erase are all states on the
--    frozen rows, never deletes); the retention policies are the
--    tenant's own authored configuration (UPDATE to change, never
--    DELETE — the run counts are the frozen evidence of what ran).
--> statement-breakpoint
REVOKE ALL ON "data_subject_requests" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "data_subject_requests" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "data_subject_requests" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "data_subject_requests" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "consent_records" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "consent_records" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "consent_records" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "consent_records" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "retention_policies" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "retention_policies" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "retention_policies" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "retention_policies" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "data_subject_requests" IS 'PHASE-058 (W-133, T-01, CR-28): the GDPR/CCPA data-subject-request register — intake → verification → fulfillment with SLA clocks and the full audit trail; the erase fulfillment is ANONYMIZATION never deletion (INV-042 — the postings survive, the PII scrubs) / سجل طلبات أصحاب البيانات: من الاستلام إلى التحقق إلى الإتمام مع ساعات SLA — الإخفاء لا الحذف حفاظاً على سلامة القيد';

--> statement-breakpoint
COMMENT ON TABLE "consent_records" IS 'PHASE-058 (W-133, T-01, CR-28): the marketing-consent register per partner contact — purpose, channel, granted/withdrawn timestamps, evidence source; the 041 channel sends perform the suppression check against it / سجل موافقات التسويق لكل جهة اتصال: الغرض والقناة ووقت المنح أو السحب مع فحص الإيقاف قبل كل إرسال';

--> statement-breakpoint
COMMENT ON TABLE "retention_policies" IS 'PHASE-058 (W-133, T-01, CR-28): the retention-policy register — per entity class, period, action (ANONYMIZE | PURGE — the journal-bearing classes pinned to ANONYMIZE at the validation seam), legal-hold override supremacy / سياسات الاستبقاء لكل فئة كيانات مع أولوية الحجز القانوني — الإخفاء لا الحذف للسجلات المالية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 183)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
