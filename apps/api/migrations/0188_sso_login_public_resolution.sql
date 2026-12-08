-- PHASE-058 (W-135 — T-03, dated 2026-12-08) ·
-- migration 0188 · THE SSO LOGIN PUBLIC RESOLUTION (the in-flight addition
-- law: a mid-wave DDL need lands as its OWN dated slot, never an edit to a
-- shipped slot — the journal's append-only law; the 0181 report-share
-- precedent verbatim).
--
--   §1 erp.sso_login_resolve(p_email_domain): the pre-GUC tenant +
--     configuration resolution — the PUBLIC login route carries no session
--     (the pre-session class, matrix §3.34's own route-plane reading): the
--     email's domain IS the resolver (the email-first login surface: the
--     user types their corporate email, the verified_domains column of an
--     ACTIVE configuration maps it to the tenant + the protocol payload).
--     SECURITY DEFINER, read-only, STABLE — the exact-domain match (a
--     presented domain resolves to the ACTIVE configurations that verify
--     it, at most one per protocol by the strict partial unique). The
--     service resolves the protocol preference (SAML first — the
--     deterministic convention, disclosed in the service) and enforces the
--     status floor (the function returns only ACTIVE rows; DRAFT/VERIFIED/
--     SUSPENDED never resolve — the activation ladder's own letter).
--
--   THE D-02/D-20 DISCLOSURE: the chain 187 → 188 · ZERO table delta
--   (a function — ENTITY_CATALOG stays 437; the Drizzle mirror unchanged)
--   · the permissions drift 431 unchanged · PUBLIC_ROUTES 19 → 21 land
--   WITH this service wave in the same increment (the login redirect +
--   the callback — the pre-session class; the token/state is the
--   credential's own carrier).
--
--   Identity surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   058 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-GUC email-domain resolution (the 0181 precedent; the 0159
--    api_key_by_hash discipline — exact-match, read-only, definer-owned).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.sso_login_resolve(p_email_domain text)
RETURNS TABLE (
  "tenant_id" uuid,
  "config_id" uuid,
  "config_no" text,
  "protocol" text,
  "saml_metadata" text,
  "oidc_discovery_url" text,
  "oidc_client_id" text,
  "client_secret_envelope" jsonb,
  "attribute_mapping" jsonb,
  "jit_rules" jsonb,
  "verified_domains" text[]
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT c."tenant_id", c."id", c."config_no", c."protocol",
         c."saml_metadata", c."oidc_discovery_url", c."oidc_client_id",
         c."client_secret_envelope", c."attribute_mapping", c."jit_rules",
         c."verified_domains"
  FROM sso_configurations c
  WHERE c."status" = 'ACTIVE'
    AND p_email_domain = ANY(c."verified_domains")
  ORDER BY c."protocol" DESC
$$;

--> statement-breakpoint
ALTER FUNCTION erp.sso_login_resolve(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.sso_login_resolve(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.sso_login_resolve(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.sso_login_resolve(text) IS 'PHASE-058 (W-135, T-03): the pre-GUC SSO login resolution — the email-domain SECURITY DEFINER projection (the 0181 precedent: the ACTIVE configurations that verify the presented domain, at most one per protocol; the status floor at the function, the account-linking + JIT floors at the service — D-04) / حل الدخول الموحد قبل سياق المستأجر: مطابقة نطاق البريد مع النطاقات الموثقة للإعدادات النشطة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 188)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
