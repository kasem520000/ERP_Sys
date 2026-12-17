-- PHASE-065 (W-271 — T-04, dated 2026-12-17) ·
-- migration 0242 · THE PARTNER BRANDING (the in-flight addition law's
-- own dated slot — the 0198/0240/0241 precedent verbatim: the W-268
-- foundation declared FOUR slots 0236–0239, the W-269/W-270 slots
-- carried the referral + partner projections; this slot is W-271's own
-- addition, ZERO TABLE DELTA — ONE COLUMN on the 0236 partner_accounts
-- register + ONE definer projection; the chain 241 → 242; the
-- ENTITY_CATALOG stays 504 (the partner_accounts row's columns summary
-- extended in the same increment — a column is not a table); the
-- permissions drift 483 UNCHANGED — no keys; the master plan's D-10
-- white-label bind + the wave ledger's W-271 row):
--
--   §1 partner_accounts."brand" jsonb — the reseller's own white-label
--     brand {primaryColor, logoUrl, tagline} (the 062 tenant_branding
--     shape precedent: the 6-digit HEX color floor + the enabled floor
--     "a color or a logo" — BOTH as CHECK constraints here, BOTH
--     mirrored at the service's typed floor with the zod shape; the
--     brand is set from the CONSOLE plane only — the partner portal
--     (W-271's own surface) is read-only by law). D-10's own letter:
--     the partner-branded login/chrome for attributed tenants applies
--     THROUGH the 062 tenant_branding substrate — NEVER a second
--     theming engine; the tenant's OWN branding ALWAYS wins when set
--     (the fallback reading, disclosed in the projection's own
--     composition site).
--
--   §2 erp.public_branding_by_name(p_tenant_name text) — THE PRE-AUTH
--     PUBLIC BRANDING RESOLUTION (D-10's binding seam + D-17's public
--     surfaces law: "the DATA-driven public surfaces ride definer
--     projections"). THE HONEST DISCLOSURE (the W-271 catch): the 062
--     shipped public summary read was a plain two-table join under the
--     app role — pre-auth (no tenant GUC, no platform GUC) FORCE RLS
--     filters BOTH tables to zero rows, so the branded login link
--     (?tenant=<name>) has been resolving null for every anonymous
--     visitor since W-211 (the 062 shape was inert, never wrong — the
--     read returned the honest default brand). THIS projection is both
--     the fix and the D-10 fallback's own read path: ONE definer call
--     resolving the tenant by the exact lower(name) match
--     (unenumerable — the 0199 public_kb class) and returning the
--     resolution MATERIALS only: the tenant's OWN enabled branding row
--     (the 062 enabled floor held inside) + the attributed ACTIVE
--     partner's brand + the plan-allow flag. THE THREE-WAY COMPOSITION
--     (own branding wins / the partner fallback when none + the plan
--     allows / nothing otherwise) lives at the ux service's pure floor
--     — unit-proven; the DB spec proves the end-to-end over HTTP.
--
--     THE PLAN FLOOR (disclosed binding): "where the plan allows" is
--     bound INSIDE the projection as the tenant's CURRENT subscription
--     (the latest non-CANCELLED by created_at — the 0241 projection's
--     own current-subscription bind) whose plan's feature_keys carry
--     platform.theming.branding — the phase letter's own "the tenant's
--     plan carries the feature key". The MATERIALIZED entitlements
--     projection (erp.tenant_active_entitlements — plan + addon
--     sources + expiry, BR-039's runtime plane) is the WRITE gate's
--     own floor (RequireFeature at PUT /ux/branding) and stays
--     untouched: the pre-auth read binds the PLAN's own promise, the
--     narrower honest letter.
--
--     THE PARTNER PICK (disclosed): a tenant may carry links to
--     multiple partners (the W-270 multi-partner reading); the
--     fallback candidate is the EARLIEST-attributed ACTIVE partner
--     with a brand set (attributed_at ASC, then partner id — the
--     deterministic pick, never an arbitrary one).
--
--     THE OWNERSHIP LAW (the 0240/0241 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — the projection is owned by the dedicated
--     BYPASSRLS definer role (erp_definer, NOLOGIN — the 0003 §2.7
--     role), with EXECUTE granted to erp_app ONLY (never PUBLIC), and
--     everything else revoked. Every table it reads (tenants ·
--     tenant_branding · partner_tenant_links · partner_accounts ·
--     subscriptions · plans) already carries its SELECT grant to
--     erp_definer (0003/0006/0021/0220/0236 — the forward-grant
--     discipline); this slot adds NO table grant.
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   065 row claims NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The partner brand column (D-10 — the white-label candidate the
--    attributed tenants' public branding falls back to; the 062 shape
--    precedent's floors at the SQL level, the service's typed floor +
--    the console route's zod shape at the code level).
--> statement-breakpoint
ALTER TABLE "partner_accounts" ADD COLUMN IF NOT EXISTS "brand" jsonb;

--> statement-breakpoint
-- The shape floor (the 062 ck_tenant_branding_* class): a brand is an
-- OBJECT whose enabled floor is "a color or a logo" — primaryColor or
-- logoUrl must be present; the extra members (tagline) are the
-- service's own vocabulary.
ALTER TABLE "partner_accounts" DROP CONSTRAINT IF EXISTS ck_partner_accounts_brand_shape;

--> statement-breakpoint
ALTER TABLE "partner_accounts" ADD CONSTRAINT ck_partner_accounts_brand_shape CHECK (
  "brand" IS NULL OR (
    jsonb_typeof("brand") = 'object'
    AND ("brand" ->> 'primaryColor' IS NOT NULL OR "brand" ->> 'logoUrl' IS NOT NULL)
  )
);

--> statement-breakpoint
-- The HEX floor (the 062 ck_tenant_branding_hex_primary class verbatim).
ALTER TABLE "partner_accounts" DROP CONSTRAINT IF EXISTS ck_partner_accounts_brand_hex;

--> statement-breakpoint
ALTER TABLE "partner_accounts" ADD CONSTRAINT ck_partner_accounts_brand_hex CHECK (
  "brand" IS NULL
  OR "brand" ->> 'primaryColor' IS NULL
  OR "brand" ->> 'primaryColor' ~ '^#[0-9A-Fa-f]{6}$'
);

--> statement-breakpoint
COMMENT ON COLUMN "partner_accounts"."brand" IS 'PHASE-065 (W-271, T-04, D-10): the reseller''s own white-label brand {primaryColor (HEX #RRGGBB), logoUrl, tagline} — the attributed tenants'' public branding summary falls back to it when the tenant has NO own enabled branding and the plan carries platform.theming.branding (the tenant''s OWN branding ALWAYS wins; the 062 tenant_branding shape precedent: a color or a logo); set from the console plane only — the partner portal is read-only / علامة الشريك التجارية: يتراجع إليها ملخص علامة المستأجرين المسندين عندما لا تكون لهم علامة ممكَّنة وخطتهم تحمل مفتاح التخصيص — وعلامة المستأجر نفسه تتقدم دائمًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The pre-auth public branding resolution (D-10's seam + D-17's law —
--    the login screen's own read; the resolution materials, never the
--    composed summary: the three-way composition is the ux service's
--    pure floor).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_branding_by_name(
  p_tenant_name text
)
RETURNS TABLE (
  "own_logo" text,
  "own_primary" text,
  "own_secondary" text,
  "own_tagline" text,
  "partner_brand" jsonb,
  "plan_allows" boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT ob.logo_storage_key AS own_logo,
         ob.accent_primary AS own_primary,
         ob.accent_secondary AS own_secondary,
         ob.login_config ->> 'tagline' AS own_tagline,
         pb.brand AS partner_brand,
         pl.allows AS plan_allows
  FROM tenants t
  LEFT JOIN LATERAL (
    -- The tenant's OWN enabled branding (the 062 read's own floor: the
    -- enabled row only — a disabled branding row never surfaces; the
    -- ck_tenant_branding_enabled_shape floor "a color or a logo" is
    -- the row's own CHECK).
    SELECT b.logo_storage_key, b.accent_primary, b.accent_secondary, b.login_config
    FROM tenant_branding b
    WHERE b.tenant_id = t.id AND b.enabled = true
    LIMIT 1
  ) ob ON true
  LEFT JOIN LATERAL (
    -- The D-10 fallback candidate: the EARLIEST-attributed ACTIVE
    -- partner carrying a brand (the deterministic multi-partner pick;
    -- the consent gate is NOT here by design — the consent gates the
    -- partner's view of tenant data, never the tenant's view of the
    -- partner's brand).
    SELECT pa.brand
    FROM partner_tenant_links l
    JOIN partner_accounts pa ON pa.id = l.partner_id
    WHERE l.tenant_id = t.id
      AND pa.status = 'ACTIVE'
      AND pa.brand IS NOT NULL
    ORDER BY l.attributed_at ASC, l.partner_id
    LIMIT 1
  ) pb ON true
  LEFT JOIN LATERAL (
    -- THE PLAN FLOOR: the current subscription's plan carries the
    -- platform.theming.branding feature key (the 0241 projection's own
    -- current-subscription bind — latest non-CANCELLED by created_at).
    SELECT (p.feature_keys @> ARRAY['platform.theming.branding']::text[]) AS allows
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.tenant_id = t.id
      AND s.status <> 'CANCELLED'
    ORDER BY s.created_at DESC
    LIMIT 1
  ) pl ON true
  WHERE lower(t.name) = lower(p_tenant_name)
  LIMIT 1
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_branding_by_name(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_branding_by_name(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_branding_by_name(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_branding_by_name(text) IS 'PHASE-065 (W-271, T-04, D-10/D-17): the pre-auth public branding resolution — the exact-name SECURITY DEFINER projection (the 0199 public_kb class: unenumerable, one lower(name) match): returns the tenant''s OWN enabled branding + the earliest-attributed ACTIVE partner''s brand + the plan-allow flag (the current subscription''s plan feature_keys carrying platform.theming.branding); the three-way composition (own wins / the partner fallback / nothing) is the ux service''s pure floor — never a second theming engine / حل العلامة العامة قبل المصادقة: علامة المستأجر الممكَّنة أولاً ثم علامة الشريك المسند حيث تسمح الخطة — والتركيب في طبقة الخدمة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 242)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
