-- PHASE-060 (W-186 — T-13, dated 2026-12-12) ·
-- migration 0211 · THE CUSTOMER-PORTAL PLANE (D-14's own letter + D-01's
-- route shape — the 0205 §1 account register's OWN service wave: the
-- register itself landed at W-174; this wave adds the ONE definer probe
-- the login reads + the typed dispute category, then binds the service
-- in the same increment): the login's pre-GUC resolution
-- (erp.portal_resolve_account — the 0058 agency-token precedent
-- verbatim: a read-only SECURITY DEFINER projection resolves
-- (token-hash) → (tenant, account, partner, contact, status) BEFORE any
-- tenant GUC can exist; the login service then re-validates under RLS
-- in the tenant scope) and the support_tickets category CHECK extension
-- ('INVOICE_DISPUTE' — the 0193 register's own CHECK floor widened
-- additively; the 059 categories ride verbatim, never rewritten).
--
--   §1 THE LOGIN PROBE (the 038/058 scoped-token precedent): the ONE
--     public pre-session surface's single index read — the hashed token
--     (SHA-256 + salt, the P-05 sealed pattern) resolves its account row
--     cross-tenant; SUSPENDED accounts NEVER resolve (the shape-uniform
--     refusal — unknown token and suspended account render the IDENTICAL
--     typed error, no oracle); the contact-scoped login plane NEVER
--     touches the staff session table (the identity-inheritance ban).
--   §2 THE TYPED DISPUTE CATEGORY (D-14: «routed to the support ticket
--     pipeline as a typed category»): support_tickets' category CHECK
--     gains 'INVOICE_DISPUTE' — the customer portal's dispute arm rides
--     the 059 support pipeline (insertTicketWithOpeningMessage + the
--     thread token + the console), never a second ticket plane. The
--     0193 rows already in the table keep their historical categories
--     verbatim (the additive-only law).
--
--   THE D-DISCLOSURE: the chain 210 → 211 · catalog 465 UNCHANGED (NO
--     new tables — the probe reads the 0205 register, the category rides
--     the 0193 table) · the drift 454 UNCHANGED (the portal keys landed
--     at 0206; the LOGIN is the one PUBLIC route — PUBLIC_ROUTES 30 → 31
--     at the route registry wave of this same increment) · ROUTE_PERMISSIONS
--     1,684 → 1,689 (the admin console's FIVE portal.customer_accounts
--     rows; the portal-session routes ride their OWN Bearer plane — the
--     SCIM class, never the session registry).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The login probe (D-14 — the ONE public pre-session resolution).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.portal_resolve_account(p_token_hash text)
RETURNS TABLE (
  tenant_id uuid,
  account_id uuid,
  partner_id uuid,
  contact_id uuid,
  display_name text,
  email text,
  account_status text,
  account_locale text
)
LANGUAGE sql SECURITY DEFINER SET search_path = public, erp AS $$
  SELECT a."tenant_id", a."id", a."partner_id", a."contact_id",
         a."display_name", a."email", a."status", a."locale"
  FROM "portal_accounts" a
  WHERE a."token_hash" = p_token_hash
    AND a."status" <> 'SUSPENDED'
  LIMIT 1;
$$;
--> statement-breakpoint
ALTER FUNCTION erp.portal_resolve_account(text) OWNER TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.portal_resolve_account(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.portal_resolve_account(text) TO erp_app;
--> statement-breakpoint
-- The session-resolution probe (the scoped plane's PER-REQUEST re-read):
-- the stateless session token carries ONLY the account pointer + the
-- issued-at; the (tenant, partner, contact) tuple NEVER rides the token —
-- every resolution re-reads the account row by PK CROSS-TENANT through
-- this projection (the suspended-account revocation floor: a suspended
-- account refuses at EVERY subsequent request, not at the 12h lapse; the
-- register IS the revocation list — the token carries none).
CREATE OR REPLACE FUNCTION erp.portal_resolve_session_account(p_account_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  account_id uuid,
  partner_id uuid,
  contact_id uuid,
  display_name text,
  email text,
  account_status text,
  account_locale text
)
LANGUAGE sql SECURITY DEFINER SET search_path = public, erp AS $$
  SELECT a."tenant_id", a."id", a."partner_id", a."contact_id",
         a."display_name", a."email", a."status", a."locale"
  FROM "portal_accounts" a
  WHERE a."id" = p_account_id
    AND a."status" <> 'SUSPENDED'
  LIMIT 1;
$$;
--> statement-breakpoint
ALTER FUNCTION erp.portal_resolve_session_account(uuid) OWNER TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.portal_resolve_session_account(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.portal_resolve_session_account(uuid) TO erp_app;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The typed dispute category (the 0193 CHECK widened additively —
--    the six standing categories ride verbatim; a disputed invoice is
--    its own typed arm on the 059 support pipeline, never a free-text
--    BILLING subclass the console cannot filter).
--> statement-breakpoint
ALTER TABLE "support_tickets"
  DROP CONSTRAINT ck_support_tickets_category_values;
--> statement-breakpoint
ALTER TABLE "support_tickets"
  ADD CONSTRAINT ck_support_tickets_category_values
    CHECK ("category" IN ('BILLING', 'TECHNICAL', 'ACCOUNT', 'FEATURE_REQUEST', 'DATA', 'OTHER', 'INVOICE_DISPUTE'));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 211)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
