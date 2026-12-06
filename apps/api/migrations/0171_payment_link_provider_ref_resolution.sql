-- PHASE-056 (W-101 — T-06, dated 2026-12-06) ·
-- migration 0171 · THE PROVIDER-REF RESOLUTION (the in-flight addition
-- law's own dated slot — the 0159/0170 precedent verbatim; ZERO table
-- delta, the chain 170 → 171):
--
--   §1 erp.payment_link_by_provider_ref(p_provider_id, p_provider_ref):
--     the pre-GUC inbound-webhook resolution. The provider's callback
--     carries ONLY the provider's own objects (the invoice/payment ids IT
--     generated) — the tenant is the resolution's OUTPUT, never its input
--     (the 0170 token-twin's own law, the 0159 pre-auth discipline
--     verbatim). The provider's refs are unique per provider ACCOUNT (the
--     provider generated them — the platform's single credential set per
--     deployment, the W-99 registry's own shape), so (provider_id,
--     provider_ref) resolves exactly one link row; the exact-match
--     projection is unenumerable and the LIMIT 1 floor is the provider's
--     own uniqueness.
--
--     THE OWNERSHIP LAW (the 0159/0170 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — the projection is owned by the dedicated
--     BYPASSRLS definer role (erp_definer, NOLOGIN — the 0003 §2.7 role),
--     with EXECUTE granted to erp_app ONLY (never PUBLIC), and everything
--     else revoked.
--
--   THE D-02 DISCLOSURE: the chain 170 → 171 · ZERO table delta (the
--   catalog stays 412; the Drizzle mirror unchanged) · the drift 410
--   unchanged · PUBLIC_ROUTES 17 → 18 lands WITH the service wave in the
--   same increment (the inbound provider webhook route — the PHASE-014
--   billing-webhook precedent).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-GUC provider-ref resolution (the 0170 token-twin; the 0159
--    api_key_by_hash pattern).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.payment_link_by_provider_ref(p_provider_id text, p_provider_ref text)
RETURNS TABLE (
  "tenant_id" uuid,
  "link_id" uuid,
  "invoice_id" uuid,
  "link_no" text,
  "status" text,
  "paid_at" timestamptz,
  "amount" numeric(20,4),
  "currency_code" char(3)
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT l."tenant_id", l."id", l."invoice_id", l."link_no", l."status",
         l."paid_at", l."amount", l."currency_code"
  FROM payment_links l
  WHERE l."provider_id" = p_provider_id
    AND l."provider_ref" = p_provider_ref
  LIMIT 1
$$;

--> statement-breakpoint
ALTER FUNCTION erp.payment_link_by_provider_ref(text, text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.payment_link_by_provider_ref(text, text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.payment_link_by_provider_ref(text, text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.payment_link_by_provider_ref(text, text) IS 'PHASE-056 (W-101, T-06): the pre-GUC provider-ref resolution for the inbound webhook — the exact-match SECURITY DEFINER projection (the 0170/0159 discipline: the provider''s own ref resolves the tenant, unenumerable) / حل مرجع المزوّد قبل سياق المستأجر: المطابقة التامة تحلّ المستأجر من مرجع المزوّد نفسه';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 171)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
