-- PHASE-057 (W-126 — T-11, dated 2026-12-08) ·
-- migration 0181 · THE REPORT-SHARE PUBLIC RESOLUTION (the in-flight
-- addition law: a mid-wave DDL need lands as its OWN dated slot, never an
-- edit to a shipped slot — the journal's append-only law; the 0170
-- payment-link precedent verbatim).
--
--   §1 erp.report_share_by_token(p_token_hash): the pre-GUC share-token
--     resolution — the PUBLIC resolve route carries no session and no
--     key: the presented token IS the credential (the invitation-token
--     / agency-callback / hosted-checkout pattern). The service hashes
--     the presented plaintext FIRST (the SHA-256 hex — the token stored
--     ONLY as its hash, the 055/056 sealed-token law), then this SECURITY
--     DEFINER projection resolves the exact hash match (one presented
--     token resolves to exactly one row — the globally-unique token_hash
--     unique). The expiry/revocation floors stay AT THE SERVICE (the
--     runtime readings — revoked/expired/unknown/malformed all render
--     the IDENTICAL 404, no existence oracle — A7 parity). The
--     definition's read-only render then rides withTenant on the
--     resolved tenant (RLS) — the share NEVER mutates anything (read-only
--     by construction).
--
--   THE D-02 DISCLOSURE: the chain 180 → 181 · ZERO table delta
--   (a function — ENTITY_CATALOG stays 420; the Drizzle mirror
--   unchanged) · the permissions drift 416 unchanged (the keys landed
--   0179) · ROUTE_PERMISSIONS 1,469 → 1,473 + PUBLIC_ROUTES 18 → 19 land
--   WITH this service wave in the same increment (the migration's own
--   code face — keys-seed-first carried, routes-land-with-the-service
--   honored).
--
--   Reporting surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   057 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-GUC share-token resolution (the 0170 payment-link
--    precedent; the 0159 api_key_by_hash discipline).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.report_share_by_token(p_token_hash text)
RETURNS TABLE (
  "tenant_id" uuid,
  "share_id" uuid,
  "definition_id" uuid,
  "params" jsonb,
  "locale" text,
  "expires_at" timestamptz,
  "revoked_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT s."tenant_id", s."id", s."definition_id", s."params", s."locale",
         s."expires_at", s."revoked_at"
  FROM report_shares s
  WHERE s."token_hash" = p_token_hash
$$;

--> statement-breakpoint
ALTER FUNCTION erp.report_share_by_token(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.report_share_by_token(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.report_share_by_token(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.report_share_by_token(text) IS 'PHASE-057 (W-126, T-11): the pre-GUC report-share token resolution — the exact-hash SECURITY DEFINER projection (the 0170 precedent: unenumerable, one globally-unique hash resolves to exactly one row; the expiry/revocation floors at the service — revoked/expired/unknown/malformed render the IDENTICAL 404, no existence oracle) / حل رمز مشاركة التقرير قبل سياق المستأجر: مطابقة التجزئة الفريدة بالضبط — صف واحد لكل رمز، والفحوص في الخدمة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 181)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
