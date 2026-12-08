-- PHASE-058 (W-136 — T-04, dated 2026-12-08) ·
-- migration 0189 · THE SCIM TOKEN PUBLIC RESOLUTION (the in-flight
-- addition law: a mid-wave DDL need lands as its OWN dated slot, never an
-- edit to a shipped slot — the journal's append-only law; the 0159
-- api_key_by_hash precedent verbatim).
--
--   §1 erp.scim_token_by_hash(p_token_hash): the pre-auth SCIM bearer
--     resolution — the /scim/v2 plane carries no session (the presented
--     token IS the credential, the 055 public-api class): the middleware
--     hashes the presented plaintext FIRST (the SHA-256 hex — the token
--     stored ONLY as its hash, GLOBALLY unique: one presented token
--     resolves to exactly one row, the api_keys key_hash class). The
--     status/expiry/revocation floors stay AT THE SERVICE (the typed
--     refusals ride the SCIM error envelope). The tenant's live state
--     rides the same projection (the suspended/sandbox floors on the
--     SAME single pre-GUC query — the 0160 api-key class). The row's
--     own `last_used_at` rides the SAME projection — the service's
--     throttled touch decides on it (D-06's 055 law: never a per-request
--     write; the stamp rides at most once per throttle window).
--
--   THE D-02/D-05 DISCLOSURE: the chain 188 → 189 · ZERO table delta
--   (a function — ENTITY_CATALOG stays 437; the Drizzle mirror unchanged)
--   · the permissions drift 431 unchanged (the identity.scim key landed
--   0187) · ROUTE_PERMISSIONS 1,481 → 1,485 (the token console's four
--   session-plane rows land WITH this service wave; the /scim/v2 plane
--   itself is bearer-authenticated through its OWN middleware — never
--   ROUTE_PERMISSIONS, never PUBLIC_ROUTES — D-05/D-20's own letter).
--
--   Identity surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   058 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-auth SCIM token resolution (the 0159 discipline; the exact
--    hash match — unenumerable, read-only, definer-owned).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.scim_token_by_hash(p_token_hash text)
RETURNS TABLE (
  "tenant_id" uuid,
  "token_id" uuid,
  "name" text,
  "expires_at" timestamptz,
  "revoked_at" timestamptz,
  "last_used_at" timestamptz,
  "tenant_status" text,
  "tenant_kind" text,
  "sandbox_expired" boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT t."tenant_id", t."id", t."name", t."expires_at", t."revoked_at",
         t."last_used_at",
         tn."status" AS tenant_status, tn."kind" AS tenant_kind,
         (tn."kind" = 'SANDBOX' AND tn."sandbox_expires_at" IS NOT NULL
           AND tn."sandbox_expires_at" <= now()) AS sandbox_expired
  FROM scim_tokens t
  JOIN tenants tn ON tn."id" = t."tenant_id"
  WHERE t."token_hash" = p_token_hash
$$;

--> statement-breakpoint
ALTER FUNCTION erp.scim_token_by_hash(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.scim_token_by_hash(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.scim_token_by_hash(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.scim_token_by_hash(text) IS 'PHASE-058 (W-136, T-04): the pre-auth SCIM bearer resolution — the exact-hash SECURITY DEFINER projection (the 0159 api_key_by_hash precedent: one globally-unique hash resolves to exactly one row; the status/expiry/revocation floors at the service — the typed SCIM error envelope; last_used_at rides the same projection for the throttled touch) / حل رمز SCIM قبل سياق المستأجر: مطابقة التجزئة الفريدة بالضبط — صف واحد لكل رمز والفحوص في الخدمة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 189)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
