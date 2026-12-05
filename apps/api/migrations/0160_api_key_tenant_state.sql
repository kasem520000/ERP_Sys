-- PHASE-055 (W-84 — T-04, dated 2026-12-05) ·
-- migration 0160 · THE API KEY RESOLUTION'S TENANT STATE (the W-83
-- projection's own dated extension — the additive law's in-flight slot):
-- the resolution now carries the TENANT's live state (status + kind +
-- the sandbox expiry) through the tenants join, because the
-- TenantContextInterceptor's floors apply to the KEY principal exactly as
-- they do to the user principal — a SUSPENDED tenant's keys refuse
-- (S-02), an expired SANDBOX tenant's keys refuse (the 0061 law), and
-- the interceptor's key branch consumes the state from the resolution
-- (never a second lookup — the SAME single pre-GUC query).
--
--   §1 DROP + CREATE erp.api_key_by_hash (the return-type widening): + "tenantStatus" +
--     "tenantKind" + "sandboxExpired" (the tenants join; the 0061
--     sandbox-expiry law verbatim: kind = 'SANDBOX' AND
--     sandbox_expires_at < now()).
--
--   THE D-01 DISCLOSURE (the in-flight addition law's own dated slot):
--   ZERO table delta (the catalog stays 405), the chain 159 → 160; the
--   function's ownership stays erp_definer (the NOLOGIN BYPASSRLS role —
--   the 0003 ownership law, unchanged).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The resolution projection's tenant-state extension (the W-83 slot's
--    own dated REPLACE — same ownership, extended output).
--> statement-breakpoint
SET ROLE erp_definer;
--> statement-breakpoint
-- PG refuses a return-type change on CREATE OR REPLACE (the W-84 honest
-- catch: "cannot change return type of existing function") — the
-- extension therefore DROPs + CREATEs (the 0136 DROP+ADD precedent for
-- in-place function widenings; the DROP-CREATE is atomic inside the
-- migration transaction — no caller can observe the gap).
DROP FUNCTION IF EXISTS erp.api_key_by_hash(text);
--> statement-breakpoint
CREATE FUNCTION erp.api_key_by_hash(p_key_hash text)
RETURNS TABLE (
  "id" uuid, "tenantId" uuid, "keyNo" text, "keyPrefix" text,
  "name" text, "nameAr" text, "scopes" text[],
  "rateLimitTier" text, "expiresAt" timestamptz, "lastUsedAt" timestamptz,
  "status" text, "revokedAt" timestamptz, "rotatedTo" uuid,
  "tenantStatus" text, "tenantKind" text, "sandboxExpired" boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT k."id", k."tenant_id", k."key_no", k."key_prefix",
         k."name", k."name_ar", k."scopes",
         k."rate_limit_tier", k."expires_at", k."last_used_at",
         k."status", k."revoked_at", k."rotated_to",
         t."status" AS "tenantStatus", t."kind" AS "tenantKind",
         (t."kind" = 'SANDBOX' AND t."sandbox_expires_at" < now()) AS "sandboxExpired"
  FROM api_keys k
  JOIN tenants t ON t."id" = k."tenant_id"
  WHERE k."key_hash" = p_key_hash
$$;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 160)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
