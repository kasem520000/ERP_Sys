-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0150 · THE ZATCA PHASE-2 REGISTERS + THE ETA MIRROR (X-08 +
-- X-09): the CSID certificate lifecycle (enrollment · renewal · status) +
-- the ZATCA clearance/reporting submission pipeline (the UBL 2.1
-- artifacts, the structured rejection handling, the resubmission
-- chaining, the PIH/ICV counter hardening) + the Egypt ETA submission
-- register mirroring the ZATCA pipeline shape so activation is a
-- provider swap, not a rework (the identical GATE discipline — the
-- documented stub refuses live submission until the verification log's
-- rows turn VERIFIED, DR-003 standing).
--
--   §1 zatca_certificates: the CSID lifecycle register — the
--     environment (SIMULATION/PRODUCTION), the validity window, the
--     public certificate (PEM), the SECRETS-MANAGED private-key
--     reference (the key itself NEVER a column — the secrets baseline),
--     the enrollment/renewal request+response bags, the renewal chain
--     (renewed_from), the status ladder ENROLLING → ACTIVE →
--     EXPIRED/REVOKED.
--   §2 zatca_submissions: the clearance/reporting pipeline per standard
--     invoice — the source provenance, the UBL digest, the invoice
--     counter (ICV) + the previous invoice hash (PIH) — the Phase-1
--     chain's own stamps, VERBATIM — the UUID + the status pipeline
--     SUBMITTED → CLEARED/REPORTED with the structured rejection
--     (codes + the response bag) and the resubmission chain
--     (retry_of_submission_id); ONE LIVE SUBMISSION per source document
--     (the partial unique — the concurrent-submission hardening's own
--     DB floor) + the idempotent submission key.
--   §3 eta_submissions: the ETA mirror — the same pipeline shape minus
--     the ZATCA-specific certificate link (the ETA credentials live in
--     the adapter settings + the secrets baseline); the GATE discipline
--     binds the adapter (the stub refuses live submission — DR-003).
--
--   THE D-02 DISCLOSURE: the chain 149 → 150 · ENTITY_CATALOG 395 → 398
--   (THREE tables this slot) · the drift 380 unchanged (the keys land in
--   0152) · ROUTE_PERMISSIONS 1,333 unchanged.
--
--   Ledger-free by design (red line §6.3): the submissions pipeline
--   records the authority exchange; the invoice's own posting rides the
--   standing sales machinery UNCHANGED (the Phase-1 law — clearing never
--   re-posts).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The CSID certificates (X-08/T-11 — the EIAS lifecycle register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "zatca_certificates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "serial_no" text NOT NULL,
  -- THE ENVIRONMENT (the simulation portal is never the production rail
  -- — the risk register's own record; the production cutover is a
  -- decision with evidence, never a column flip).
  "environment" text NOT NULL DEFAULT 'SIMULATION',
  -- THE VALIDITY WINDOW.
  "not_before" timestamptz NOT NULL,
  "not_after" timestamptz NOT NULL,
  -- THE PUBLIC CERTIFICATE (PEM — public material).
  "certificate_pem" text NOT NULL,
  -- THE SECRETS-MANAGED KEY REFERENCE (the private key NEVER a column,
  -- never a log — the secrets baseline; the reference is the secrets
  -- store's own key).
  "secret_key_ref" text NOT NULL,
  -- THE EIAS BAGS (the enrollment/renewal request + response evidence).
  "enrollment_request" jsonb NOT NULL DEFAULT '{}',
  "enrollment_response" jsonb NOT NULL DEFAULT '{}',
  -- THE RENEWAL CHAIN (a renewal is a new row chained to its
  -- predecessor — history append-only).
  "renewed_from" uuid,
  -- THE LIFECYCLE (enrollment → active → expired/revoked).
  "status" text NOT NULL DEFAULT 'ENROLLING',
  "activated_at" timestamptz,
  "revoked_at" timestamptz,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_zatca_certificates PRIMARY KEY ("id"),
  CONSTRAINT uq_zatca_certificates_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_zatca_certificates_tenant_serial UNIQUE ("tenant_id", "serial_no"),
  CONSTRAINT ck_zatca_certificates_environment
    CHECK ("environment" IN ('SIMULATION', 'PRODUCTION')),
  CONSTRAINT ck_zatca_certificates_status
    CHECK ("status" IN ('ENROLLING', 'ACTIVE', 'EXPIRED', 'REVOKED')),
  -- THE ACTIVE SHAPE FLOOR: ACTIVE ⇔ activated_at; REVOKED ⇔ revoked_at.
  CONSTRAINT ck_zatca_certificates_active_shape
    CHECK (
      ("status" <> 'ACTIVE' OR "activated_at" IS NOT NULL)
      AND ("status" <> 'REVOKED' OR "revoked_at" IS NOT NULL)
    ),
  -- THE VALIDITY WINDOW LAW.
  CONSTRAINT ck_zatca_certificates_window
    CHECK ("not_after" > "not_before"),
  -- ONE ACTIVE CSID PER (tenant, environment): the enrollment's own
  -- single-active floor.
  CONSTRAINT ck_zatca_certificates_renewal_shape
    CHECK ("status" <> 'ACTIVE' OR "revoked_at" IS NULL),
  CONSTRAINT fk_zatca_certificates_renewed_from
    FOREIGN KEY ("renewed_from", "tenant_id")
    REFERENCES "zatca_certificates" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_zatca_certificates_serial_shape
    CHECK ("serial_no" ~ '^[A-Za-z0-9_.:/-]{1,120}$'),
  CONSTRAINT ck_zatca_certificates_pem_shape
    CHECK ("certificate_pem" LIKE '-----BEGIN%'),
  CONSTRAINT ck_zatca_certificates_secret_ref_shape
    CHECK ("secret_key_ref" ~ '^[A-Za-z0-9_./:-]{1,200}$'),
  CONSTRAINT ck_zatca_certificates_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- ONE ACTIVE CSID per (tenant, environment) — the single-active law.
CREATE UNIQUE INDEX IF NOT EXISTS uq_zatca_certificates_tenant_env_active
  ON "zatca_certificates" ("tenant_id", "environment")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_zatca_certificates_tenant_status_window
  ON "zatca_certificates" ("tenant_id", "status", "not_after");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The ZATCA submissions (X-08/T-12 — the clearance/reporting pipeline).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "zatca_submissions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "submission_no" text NOT NULL,
  -- THE SOURCE DOCUMENT (the standard invoice — ADR-0006 identity).
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "invoice_no" text NOT NULL,
  -- THE CSID USED (the certificate row's own link).
  "certificate_id" uuid NOT NULL,
  -- THE PHASE-1 CHAIN'S OWN STAMPS (VERBATIM — the 037 chain: the
  -- invoice counter ICV + the previous invoice hash PIH; the
  -- counter hardening's concurrency test rides the idempotence
  -- below, never a parallel counter register).
  "invoice_counter" integer NOT NULL,
  "previous_invoice_hash" text,
  -- THE UBL ARTIFACT (the digest + the artifact pointer — the file
  -- itself rides the artifacts machinery, never a column blob).
  "ubl_digest" text NOT NULL,
  "ubl_artifact_uri" text NOT NULL,
  -- THE AUTHORITY EXCHANGE (the clearance UUID + the status pipeline +
  -- the structured rejection bag + the warnings).
  "authority_uuid" text,
  "status" text NOT NULL DEFAULT 'SUBMITTED',
  "cleared_at" timestamptz,
  "reported_at" timestamptz,
  "rejection" jsonb,
  "warnings" jsonb,
  "response_bag" jsonb NOT NULL DEFAULT '{}',
  -- THE RESUBMISSION CHAIN (a rejected row is TERMINAL for the row; a
  -- resubmission after fixing the document is a NEW row chained via
  -- retry_of — history append-only, the 023 state-machine law).
  "retry_of_submission_id" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_zatca_submissions PRIMARY KEY ("id"),
  CONSTRAINT uq_zatca_submissions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_zatca_submissions_tenant_no UNIQUE ("tenant_id", "submission_no"),
  -- THE STATUS PIPELINE (SUBMITTED → CLEARED / REPORTED; REJECTED
  -- terminal per row — the resubmission is a new row).
  CONSTRAINT ck_zatca_submissions_status
    CHECK ("status" IN ('SUBMITTED', 'CLEARED', 'REPORTED', 'REJECTED', 'FAILED')),
  -- THE CLEARED/REPORTED SHAPE FLOORS: the stamps ride their statuses.
  CONSTRAINT ck_zatca_submissions_cleared_shape
    CHECK (
      ("status" <> 'CLEARED' OR "cleared_at" IS NOT NULL)
      AND ("status" <> 'REPORTED' OR "reported_at" IS NOT NULL)
    ),
  -- THE REJECTION SHAPE FLOOR: REJECTED ⇔ the structured rejection bag.
  CONSTRAINT ck_zatca_submissions_rejection_shape
    CHECK (
      ("status" <> 'REJECTED' OR ("rejection" IS NOT NULL AND "cleared_at" IS NULL))
    ),
  -- THE TERMINAL-SETTLED FLOOR: the accepted pair carries the UUID.
  CONSTRAINT ck_zatca_submissions_uuid_shape
    CHECK (
      "status" NOT IN ('CLEARED', 'REPORTED') OR "authority_uuid" IS NOT NULL
    ),
  CONSTRAINT ck_zatca_submissions_counter_positive
    CHECK ("invoice_counter" >= 1),
  CONSTRAINT ck_zatca_submissions_hash_shape
    CHECK ("previous_invoice_hash" IS NULL OR "previous_invoice_hash" ~ '^[0-9a-fA-F]{64}$'),
  CONSTRAINT ck_zatca_submissions_source_shape
    CHECK ("source_type" ~ '^[a-z_]{1,40}$'),
  CONSTRAINT ck_zatca_submissions_no_shape
    CHECK ("submission_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_zatca_submissions_certificate
    FOREIGN KEY ("certificate_id", "tenant_id")
    REFERENCES "zatca_certificates" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_zatca_submissions_retry_of
    FOREIGN KEY ("retry_of_submission_id", "tenant_id")
    REFERENCES "zatca_submissions" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_zatca_submissions_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- THE CONCURRENT-SUBMISSION HARDENING (the DB floor): ONE LIVE
-- submission per source document — a second submission attempt on the
-- same document is refused while one stands live (the resubmission
-- after a terminal REJECTED is a NEW row — the retry chain's own law).
CREATE UNIQUE INDEX IF NOT EXISTS uq_zatca_submissions_tenant_source_live
  ON "zatca_submissions" ("tenant_id", "source_type", "source_id")
  WHERE "status" IN ('SUBMITTED', 'CLEARED', 'REPORTED');

--> statement-breakpoint
-- THE IDEMPOTENT SUBMISSION KEY (the hardened PIH/ICV face): one
-- submission per (source, invoice counter) — a retried row never
-- consumes a counter twice.
CREATE UNIQUE INDEX IF NOT EXISTS uq_zatca_submissions_tenant_source_counter
  ON "zatca_submissions" ("tenant_id", "source_type", "source_id", "invoice_counter");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_zatca_submissions_tenant_status_created
  ON "zatca_submissions" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The ETA submissions (X-09/T-13 — the mirror shape, the provider swap).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "eta_submissions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "submission_no" text NOT NULL,
  "source_type" text NOT NULL,
  "source_id" uuid NOT NULL,
  "invoice_no" text NOT NULL,
  -- THE DOCUMENT DIGEST + THE ARTIFACT POINTER (the mirror of the ZATCA
  -- shape; the ETA payload format is the adapter's own concern — the
  -- GATE discipline holds until the verification log's ETA rows turn
  -- VERIFIED, DR-003 standing).
  "document_digest" text NOT NULL,
  "document_artifact_uri" text NOT NULL,
  "authority_uuid" text,
  "status" text NOT NULL DEFAULT 'SUBMITTED',
  "accepted_at" timestamptz,
  "rejection" jsonb,
  "response_bag" jsonb NOT NULL DEFAULT '{}',
  "retry_of_submission_id" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_eta_submissions PRIMARY KEY ("id"),
  CONSTRAINT uq_eta_submissions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_eta_submissions_tenant_no UNIQUE ("tenant_id", "submission_no"),
  CONSTRAINT ck_eta_submissions_status
    CHECK ("status" IN ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'FAILED')),
  CONSTRAINT ck_eta_submissions_accepted_shape
    CHECK ("status" <> 'ACCEPTED' OR "accepted_at" IS NOT NULL),
  CONSTRAINT ck_eta_submissions_rejection_shape
    CHECK ("status" <> 'REJECTED' OR ("rejection" IS NOT NULL AND "accepted_at" IS NULL)),
  CONSTRAINT ck_eta_submissions_uuid_shape
    CHECK ("status" <> 'ACCEPTED' OR "authority_uuid" IS NOT NULL),
  CONSTRAINT ck_eta_submissions_source_shape
    CHECK ("source_type" ~ '^[a-z_]{1,40}$'),
  CONSTRAINT ck_eta_submissions_no_shape
    CHECK ("submission_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_eta_submissions_retry_of
    FOREIGN KEY ("retry_of_submission_id", "tenant_id")
    REFERENCES "eta_submissions" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_eta_submissions_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- THE ONE-LIVE-SUBMISSION LAW (the mirror of the ZATCA hardening).
CREATE UNIQUE INDEX IF NOT EXISTS uq_eta_submissions_tenant_source_live
  ON "eta_submissions" ("tenant_id", "source_type", "source_id")
  WHERE "status" IN ('SUBMITTED', 'ACCEPTED');

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_eta_submissions_tenant_status_created
  ON "eta_submissions" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over all three tables.
--> statement-breakpoint
ALTER TABLE "zatca_certificates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "zatca_certificates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"zatca_certificates"');
--> statement-breakpoint
ALTER TABLE "zatca_submissions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "zatca_submissions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"zatca_submissions"');
--> statement-breakpoint
ALTER TABLE "eta_submissions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "eta_submissions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"eta_submissions"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'zatca_certificates', 'zatca_submissions', 'eta_submissions'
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
-- 5. Grants — the evidence discipline (no DELETE on any of the three;
--    the submissions are append-once history).
--> statement-breakpoint
REVOKE ALL ON "zatca_certificates" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "zatca_certificates" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "zatca_certificates" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "zatca_certificates" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "zatca_submissions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "zatca_submissions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "zatca_submissions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "zatca_submissions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "eta_submissions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "eta_submissions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "eta_submissions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "eta_submissions" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "zatca_certificates" IS 'PHASE-054 (W-67, T-01/T-11, X-08): the CSID certificate lifecycle — enrollment/renewal/status with the secrets-managed key (never a column) and the single-active law per environment / دورة حياة شهادة CSID: التسجيل والتجديد والحالة، والمفتاح في خزنة الأسرار لا في الأعمدة، وقانون الشهادة النشطة الواحدة لكل بيئة';

--> statement-breakpoint
COMMENT ON TABLE "zatca_submissions" IS 'PHASE-054 (W-67, T-01/T-12, X-08): the ZATCA clearance/reporting pipeline per standard invoice — the Phase-1 PIH/ICV stamps, the UBL artifact, the status pipeline with the structured rejection and the resubmission chain, the concurrent-submission hardening / خط أنابيب المخالصة والإبلاغ للفاتورة المعيارية: أختام السلسلة والوثيقة وحالات المسار والرفض المهيكل وإعادة الإرسال وتحصين التزامن';

--> statement-breakpoint
COMMENT ON TABLE "eta_submissions" IS 'PHASE-054 (W-67, T-01/T-13, X-09): the Egypt ETA submission register mirroring the ZATCA shape (the provider swap) — the GATE discipline holds: the stub refuses live submission until verification (DR-003) / سجل إرسالات هيئة الضرائب المصرية بمرآة الشكل السعودي، والانضباط قائم: الرفض حتى إتمام التحقق';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 150)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
