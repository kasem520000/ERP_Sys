-- PHASE-061 (W-199 — T-07, dated 2026-12-13) · THE EXTERNAL-POS TOKEN
-- RESOLUTION (the pre-auth lookup — the 055 0159 api_key_by_hash
-- precedent verbatim adapted to the POS plane): the presented token IS
-- the capability, resolved by its EXACT SHA-256 hash through a SECURITY
-- DEFINER projection — unenumerable (only the exact-hash match reads a
-- row) and revocable (the status/expiry floors live in the service, the
-- 0003 §2.7 law). RLS cannot serve this lookup: the tenant is not yet
-- known when the token is presented (the tenant GUC is the resolution's
-- OUTPUT, never its input) — the definer path is the standing precedent
-- for exactly this class (invitation tokens, session resolution, the
-- 055 api keys).
--
--   §1 erp.pos_api_token_by_hash(p_key_hash): the register shape + the
--     tenant_id the W-199 order-push endpoint resolves the push tenant
--     from — the function is STABLE (read-only), owned by the dedicated
--     NOLOGIN BYPASSRLS role `erp_definer` (the 0159 ownership law
--     verbatim — FORCE RLS applies even to the table owner, so the
--     erp_migrate-owned path would read zero rows; 0214 §4 already
--     granted erp_definer SELECT on pos_api_tokens), executable by
--     erp_app ONLY (never PUBLIC).
--
--   THE HONEST SIXTH-SLOT DISCLOSURE (the 0216 fifth-slot class): the
--   master plan's D-01 bound the TABLE slots at four (0212–0215) and the
--   plan's own delivery already disclosed 0216 (the outbox CHECK
--   widening — zero tables). THIS slot is the SAME data-only class: ZERO
--   new tables (the catalog 472 UNCHANGED), ZERO RLS rows, ONE definer
--   function + its grants — the seam's own demand (the pre-tenant
--   resolution CANNOT ride RLS; the 055 precedent's own shape), the
--   chain 216 → 217, the miss disclosed here at the delivery.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The resolution projection (the 0003 §2.7 / 0159 precedent —
--    pre-auth, exact-hash, unenumerable, revocable at the service floor).
--> statement-breakpoint
SET ROLE erp_definer;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.pos_api_token_by_hash(p_key_hash text)
RETURNS TABLE (
  "id" uuid, "tenantId" uuid, "tokenNo" text, "keyPrefix" text,
  "name" text, "nameAr" text, "scopes" text[],
  "rateLimitPerMinute" integer, "expiresAt" timestamptz, "lastUsedAt" timestamptz,
  "status" text, "revokedAt" timestamptz, "rotatedTo" uuid
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT t."id", t."tenant_id", t."token_no", t."key_prefix",
         t."name", t."name_ar", t."scopes",
         t."rate_limit_per_minute", t."expires_at", t."last_used_at",
         t."status", t."revoked_at", t."rotated_to"
  FROM pos_api_tokens t
  WHERE t."key_hash" = p_key_hash
$$;

--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION erp.pos_api_token_by_hash(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.pos_api_token_by_hash(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.pos_api_token_by_hash(text) IS 'PHASE-061 (W-199, T-07): the pre-auth external-POS token resolution — the exact-hash SECURITY DEFINER projection (the 055 api_key_by_hash precedent: unenumerable, revocable; the status/expiry floors at the service) / حل رمز نقاط البيع الخارجي قبل المصادقة: إسقاط المطابقة التامة للهاش — غير قابل للعدّ وقابل للإبطال';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 217)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
