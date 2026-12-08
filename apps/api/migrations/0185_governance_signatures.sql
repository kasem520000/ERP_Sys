-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0185 · THE GOVERNANCE-SIGNATURES TABLES (CR-28 — the
-- Enterprise Identity & Governance foundation's fourth slot; the master
-- plan's D-17 shape): the signature requests (the document hash, the
-- signer identity — platform user or partner contact — the evidence
-- trail, the audit-grade timestamps, the signing-authority check
-- recorded) and the signature events (APPEND-ONLY: sent/viewed/signed/
-- declined/invalidated with IP/UA and the hash re-verification at every
-- event — no UPDATE, no DELETE, the frozen evidence ledger).
--
--   §1 signature_requests: the request register — the request_no (SG-
--     shape), the document axis (DOCUMENT | REPORT_SNAPSHOT with the
--     polymorphic doc_ref + the stored SHA-256 document hash — any
--     later mutation invalidates the signature VISIBLY at the
--     re-verification seam), the signer axis (EXACTLY ONE: platform
--     user OR partner contact — the XOR floor), the status ladder
--     (SENT → VIEWED → SIGNED | DECLINED | EXPIRED | INVALIDATED), the
--     signing-authority record (the L1-13 matrix check at signature
--     time — a request outside the matrix is a typed rejection at the
--     service; the checked rule is recorded here), the expiry, the
--     completed_at stamp.
--   §2 signature_events: the APPEND-ONLY evidence ledger — the event
--     kind (SENT | VIEWED | SIGNED | DECLINED | INVALIDATED), the IP +
--     the user agent, the hash_verified flag (the re-verification at
--     EVERY event — the honest evidence), the note. NO UPDATE, NO
--     DELETE grants (the 055 webhook-deliveries class verbatim).
--
--   THE D-02/D-03 DISCLOSURE: the chain 184 → 185 · ENTITY_CATALOG 432 →
--   434 (TWO tables this slot) · the permissions drift 416 unchanged
--   (the FIFTEEN keys land in 0187) · ROUTE_PERMISSIONS 1,473 unchanged.
--
--   Audit-grade e-signature, NEVER a licensed trust-service signature —
--   the honest wording carries to the UI, GOVERNANCE.md, and the
--   completion report (the phase doc §7's own overstatement mitigation).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The signature requests.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "signature_requests" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "request_no" text NOT NULL,
  "doc_type" text NOT NULL,
  "doc_ref" uuid NOT NULL,
  "doc_label" text,
  -- THE DOCUMENT HASH (the SHA-256 at request time — the frozen anchor;
-- the re-verification at every event + the visible INVALIDATED on drift).
  "document_hash" char(64) NOT NULL,
  "signer_type" text NOT NULL,
  "signer_user_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "signer_partner_contact_id" uuid,
  "signer_name" text NOT NULL,
  "signer_email" text,
  "status" text NOT NULL DEFAULT 'SENT',
  -- THE SIGNING-AUTHORITY RECORD (the L1-13 matrix check at signature
  -- time — the rule consulted + the ceiling, recorded on the request).
  "authority_rule_no" text,
  "authority_checked_at" timestamptz,
  "authority_outcome" text,
  "expires_at" timestamptz,
  "completed_at" timestamptz,
  "notes" text,
  CONSTRAINT pk_signature_requests PRIMARY KEY ("id"),
  CONSTRAINT uq_signature_requests_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_signature_requests_tenant_no UNIQUE ("tenant_id", "request_no"),
  CONSTRAINT ck_signature_requests_no_shape
    CHECK ("request_no" ~ '^SG-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_signature_requests_doc_type_values
    CHECK ("doc_type" IN ('DOCUMENT', 'REPORT_SNAPSHOT')),
  CONSTRAINT ck_signature_requests_hash_shape
    CHECK ("document_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT ck_signature_requests_signer_type_values
    CHECK ("signer_type" IN ('USER', 'PARTNER_CONTACT')),
  -- THE SIGNER XOR FLOOR (exactly one signer axis).
  CONSTRAINT ck_signature_requests_signer_axis
    CHECK (("signer_user_id" IS NULL) <> ("signer_partner_contact_id" IS NULL)),
  CONSTRAINT ck_signature_requests_status_values
    CHECK ("status" IN ('SENT', 'VIEWED', 'SIGNED', 'DECLINED', 'EXPIRED', 'INVALIDATED')),
  CONSTRAINT ck_signature_requests_authority_outcome_values
    CHECK ("authority_outcome" IS NULL OR "authority_outcome" IN ('PASS', 'REJECTED', 'NOT_APPLICABLE')),
  CONSTRAINT ck_signature_requests_expiry_shape
    CHECK ("expires_at" IS NULL OR "expires_at" > "created_at"),
  CONSTRAINT ck_signature_requests_completed_shape
    CHECK ("completed_at" IS NULL OR "completed_at" >= "created_at"),
  CONSTRAINT ck_signature_requests_terminal_shape
    CHECK (
      "status" NOT IN ('SIGNED', 'DECLINED', 'EXPIRED', 'INVALIDATED')
      OR "completed_at" IS NOT NULL
    ),
  CONSTRAINT ck_signature_requests_signer_name_length
    CHECK (length("signer_name") BETWEEN 1 AND 300),
  CONSTRAINT fk_signature_requests_partner_contact
    FOREIGN KEY ("signer_partner_contact_id", "tenant_id")
    REFERENCES "partner_contacts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_signature_requests_tenant_status
  ON "signature_requests" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_signature_requests_tenant_doc
  ON "signature_requests" ("tenant_id", "doc_type", "doc_ref");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The signature events (APPEND-ONLY — the frozen evidence ledger).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "signature_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "request_id" uuid NOT NULL,
  "event_kind" text NOT NULL,
  "ip" text,
  "user_agent" text,
  -- THE HASH RE-VERIFICATION (computed at EVERY event — the honest
  -- evidence trail; a drift records false here and the request's
  -- INVALIDATED transition follows at the service).
  "hash_verified" boolean NOT NULL DEFAULT true,
  "note" text,
  CONSTRAINT pk_signature_events PRIMARY KEY ("id"),
  CONSTRAINT uq_signature_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_signature_events_kind_values
    CHECK ("event_kind" IN ('SENT', 'VIEWED', 'SIGNED', 'DECLINED', 'INVALIDATED')),
  CONSTRAINT ck_signature_events_ip_shape
    CHECK ("ip" IS NULL OR ("ip" ~ '^[0-9a-fA-F.:]{3,45}$')),
  CONSTRAINT ck_signature_events_ua_length
    CHECK ("user_agent" IS NULL OR length("user_agent") BETWEEN 1 AND 500),
  CONSTRAINT fk_signature_events_request
    FOREIGN KEY ("request_id", "tenant_id")
    REFERENCES "signature_requests" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_signature_events_tenant_request
  ON "signature_events" ("tenant_id", "request_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "signature_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "signature_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"signature_requests"');
--> statement-breakpoint
ALTER TABLE "signature_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "signature_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"signature_events"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['signature_requests', 'signature_events'] LOOP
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
-- 4. Grants — the frozen-evidence discipline: the signature requests
--    are UPDATE-able (the status ladder walks) but never DELETE-able (a
--    signature request is legal evidence — the DECLINED/EXPIRED/
--    INVALIDATED states are the honest terminals); the signature events
--    are APPEND-ONLY — INSERT + SELECT, no UPDATE, no DELETE (the 055
--    delivery-ledger class verbatim).
--> statement-breakpoint
REVOKE ALL ON "signature_requests" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "signature_requests" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "signature_requests" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "signature_requests" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "signature_events" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "signature_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "signature_events" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "signature_events" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "signature_requests" IS 'PHASE-058 (W-133, T-01, CR-28): the e-signature requests — the document hash, the signer identity (user or partner contact — the XOR floor), the status ladder, the signing-authority record (the L1-13 check); audit-grade e-signature, never a licensed trust-service signature / طلبات التوقيع الإلكتروني: بصمة المستند وهوية الموقّع وسجل الصلاحية — توقيع تدقيقي وليس تأهيلياً';

--> statement-breakpoint
COMMENT ON TABLE "signature_events" IS 'PHASE-058 (W-133, T-01, CR-28): the append-only signature evidence ledger — sent/viewed/signed/declined/invalidated with IP/UA and the hash re-verification at every event / سجل أدلة التوقيع الإضافي فقط: مع البصمة و IP والوكيل وكل حدث يعيد التحقق';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 185)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
