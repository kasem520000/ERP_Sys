-- PHASE-055 (W-83 — T-03, dated 2026-12-05) ·
-- migration 0159 · THE API KEY RESOLUTION (the pre-auth lookup — the
-- 0003 invitation_by_token precedent verbatim): the presented key IS the
-- capability, resolved by its EXACT SHA-256 hash through a SECURITY
-- DEFINER projection — unenumerable (only the exact-hash match reads a
-- row) and revocable (the status/expiry floors live in the service, the
-- 0003 §2.7 law). RLS cannot serve this lookup: the tenant is not yet
-- known when the key is presented (the tenant GUC is the resolution's
-- OUTPUT, never its input) — the definer path is the standing precedent
-- for exactly this class (invitation tokens, session resolution).
--
--   §1 erp.api_key_by_hash(p_key_hash): the register shape + the
--     tenant_id the W-84 public auth guard resolves the synthetic
--     key-principal from — the function is STABLE (read-only), owned by
--     the definer role, executable by erp_app ONLY (never PUBLIC).
--
--   THE D-01 DISCLOSURE (the in-flight addition law's own dated slot):
--   the W-82 foundation declared THREE slots (0156–0158); this
--   resolution slot is W-83's own addition — ZERO table delta (the
--   catalog stays 405), the chain 158 → 159.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The resolution projection (the 0003 §2.7 precedent — pre-auth,
--    exact-hash, unenumerable, revocable at the service floor).
--
--    THE OWNERSHIP LAW (the 0003 §pre-GUC record, verbatim): FORCE RLS
--    applies even to the table owner, so erp_migrate-owned functions
--    would read zero rows — the projection is owned by the dedicated
--    NOLOGIN BYPASSRLS role `erp_definer` (the standard PostgreSQL
--    pattern for controlled RLS escape hatches; 0156 already granted
--    erp_definer SELECT on api_keys). No password, no login, no table
--    grants beyond the SELECTs it already holds.
--> statement-breakpoint
SET ROLE erp_definer;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.api_key_by_hash(p_key_hash text)
RETURNS TABLE (
  "id" uuid, "tenantId" uuid, "keyNo" text, "keyPrefix" text,
  "name" text, "nameAr" text, "scopes" text[],
  "rateLimitTier" text, "expiresAt" timestamptz, "lastUsedAt" timestamptz,
  "status" text, "revokedAt" timestamptz, "rotatedTo" uuid
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT k."id", k."tenant_id", k."key_no", k."key_prefix",
         k."name", k."name_ar", k."scopes",
         k."rate_limit_tier", k."expires_at", k."last_used_at",
         k."status", k."revoked_at", k."rotated_to"
  FROM api_keys k
  WHERE k."key_hash" = p_key_hash
$$;

--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION erp.api_key_by_hash(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.api_key_by_hash(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.api_key_by_hash(text) IS 'PHASE-055 (W-83, T-03): the pre-auth API key resolution — the exact-hash SECURITY DEFINER projection (the 0003 invitation_by_token precedent: unenumerable, revocable; the status/expiry floors at the service) / حل مفتاح API قبل المصادقة: إسقاط المطابقة التامة للهاش — غير قابل للعدّ وقابل للإبطال';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 159)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
