-- PHASE-065 (W-270 — T-03, dated 2026-12-17) ·
-- migration 0241 · THE PARTNER AGGREGATE RESOLUTION (the in-flight
-- addition law's own dated slot — the 0198/0240 precedent verbatim: the
-- W-268 foundation declared FOUR slots 0236–0239; this projection slot is
-- W-270's own addition, ZERO TABLE DELTA — functions only — the chain
-- 240 → 241; the ENTITY_CATALOG stays 504, the Drizzle mirror stays
-- unchanged — a function is not a table; the permissions drift 483
-- UNCHANGED — no keys; the master plan's D-04 platform-aggregate law +
-- the wave ledger's W-270 row):
--
--   §1 erp.growth_partner_commission_revenue(p_partner_id, p_from,
--     p_to) — THE COMMISSION REVENUE FOLD (D-04): the cross-tenant
--     aggregate over the attributed tenants' subscription_invoices
--     (status IN ('PAID','OPEN'), the invoice period inside the window)
--     rides a SECURITY DEFINER projection, NEVER a policy widening on a
--     tenant table, and GUARDS ITSELF IN-BODY on
--     erp.platform_scope_active() — the function REFUSES to run outside
--     a platform-scope transaction (the 0198 definer-projection
--     precedent's own guard class, extended per D-04's letter: "every
--     cross-tenant aggregate … guarded in-body by
--     erp.platform_scope_active()"). Returns the fold triple:
--     attributed_revenue numeric(19,4) + tenant_count bigint (the
--     DISTINCT attributed tenants with invoices in the window) +
--     currency text — THE SINGLE-CURRENCY ASSUMPTION (documented here,
--     the function's own COMMENT carries it): the fold returns the
--     currency of the MAX-REVENUE currency group; the PLACEHOLDER
--     billing reality is single-currency (the 0008-seeded plans carry
--     one billing currency; the service layer guards the assumption).
--
--   §2 erp.growth_partner_portal_tenants(p_partner_id) — THE
--     CONSENT-GATED PORTAL PROJECTION (D-09; acceptance #3's own
--     floor): the partner plane's view over the attributed tenants'
--     STATUS ONLY — tenant name / plan key / subscription lifecycle
--     stage / health band — with THE CONSENT JOIN INSIDE THE FUNCTION:
--     partner_tenant_links rows WHERE consent_granted_at IS NOT NULL.
--     WITHOUT the recorded consent row NO tenant data returns,
--     STRUCTURALLY — the function's own floor, not a service-layer
--     filter. NO business data columns by construction (no invoices, no
--     amounts, no documents — only name/plan/stage/health; the W-270
--     DB spec asserts the return column set at the SQL level). NO
--     platform-scope guard on this one — the partner plane is its
--     consumer (W-271's login resolves the partner id BEFORE calling
--     it; the consent join is the floor that stays).
--
--     THE OWNERSHIP LAW (the 0240 §1 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — both projections are owned by the
--     dedicated BYPASSRLS definer role (erp_definer, NOLOGIN — the
--     0003 §2.7 role), with EXECUTE granted to erp_app ONLY (never
--     PUBLIC), and everything else revoked. The cross-tenant reads
--     (subscription_invoices · subscriptions · plans · tenants ·
--     customer_health_scores) ride the two definer functions ONLY
--     (D-04) — every one of those tables already carries its SELECT
--     grant to erp_definer (0006/0021/0236/0237 — the forward-grant
--     discipline; this slot adds NO table grant).
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   065 row claims NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The platform-guarded commission revenue fold (D-04 — the OA-06
--    budget row rides the 0236/0237 indexes: ix_partner_tenant_links_
--    tenant + ix_subscription_invoices_tenant; the fold is a two-scan
--    windowed aggregate, never a per-tenant app loop).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_partner_commission_revenue(
  p_partner_id uuid,
  p_from date,
  p_to date
)
RETURNS TABLE (
  "attributed_revenue" numeric,
  "tenant_count" bigint,
  "currency" text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW: the cross-tenant fold REFUSES to
  -- run outside a platform-scope transaction — the definer projection
  -- exists for the platform plane's own folds (the console statement
  -- compute), never as an RLS bypass a tenant session could invoke.
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'growth_partner_commission_revenue requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant fold never runs outside a platform-scope transaction / يتطلب حساب إيرادات عمولة الشريك نطاق المنصة: لا يجري أي تجميع عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    WITH matched AS (
      SELECT si."amount" AS amount,
             si."tenant_id" AS tenant_id,
             si."currency_code" AS currency_code
      FROM subscription_invoices si
      JOIN partner_tenant_links l ON l."tenant_id" = si."tenant_id"
      WHERE l."partner_id" = p_partner_id
        AND si."period_start" >= p_from
        AND si."period_end" <= p_to
        AND si."status" IN ('PAID', 'OPEN')
    )
    SELECT COALESCE(t.revenue, 0::numeric),
           COALESCE(t.tenant_count, 0::bigint),
           -- currency_code is character(3) (0021) — cast to the RETURNS
           -- TABLE's own text column (the 42804 catch, repaired in the
           -- same increment).
           dom.currency::text
    FROM (
      SELECT SUM(m.amount) AS revenue,
             COUNT(DISTINCT m.tenant_id)::bigint AS tenant_count
      FROM matched m
    ) t
    LEFT JOIN LATERAL (
      -- THE SINGLE-CURRENCY ASSUMPTION, honestly bound: the dominant
      -- currency group (max revenue, then the lowest code for a stable
      -- pick) — the PLACEHOLDER billing reality is single-currency, so
      -- this is the one group in practice; the service guards.
      SELECT c.currency_code AS currency
      FROM matched c
      GROUP BY c.currency_code
      ORDER BY SUM(c.amount) DESC, c.currency_code ASC
      LIMIT 1
    ) dom ON true;
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_partner_commission_revenue(uuid, date, date) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_partner_commission_revenue(uuid, date, date) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_partner_commission_revenue(uuid, date, date) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_partner_commission_revenue(uuid, date, date) IS 'PHASE-065 (W-270, T-03, D-04): the platform-guarded partner commission revenue fold — the SECURITY DEFINER aggregate over the attributed tenants'' subscription invoices (PAID/OPEN inside the window; guarded in-body on erp.platform_scope_active — the function refuses outside a platform-scope transaction; never a policy widening). SINGLE-CURRENCY ASSUMPTION: the returned currency is the max-revenue currency group; the PLACEHOLDER billing reality is single-currency / حساب إيرادات عمولة الشريك: تجميع محدد على فواتير المستأجرين المسندين مع حراسة نطاق المنصة داخل الدالة، وافتراض عملة واحدة موثق (عملة المجموعة الأعلى إيرادًا)';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The consent-gated partner portal projection (D-09 — acceptance #3's
--    own floor: the consent join INSIDE the function; the current
--    subscription bind mirrors the billing store's own
--    currentSubscriptionRow shape — latest non-CANCELLED by created_at).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_partner_portal_tenants(
  p_partner_id uuid
)
RETURNS TABLE (
  "tenant_name" text,
  "plan_key" text,
  "lifecycle_stage" text,
  "health_band" text,
  "consent_granted_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT t."name" AS tenant_name,
         sub.plan_key,
         sub.status AS lifecycle_stage,
         chs.band AS health_band,
         l."consent_granted_at"
  FROM partner_tenant_links l
  JOIN tenants t ON t."id" = l."tenant_id"
  LEFT JOIN LATERAL (
    SELECT s."status" AS status,
           p."key" AS plan_key
    FROM subscriptions s
    JOIN plans p ON p."id" = s."plan_id"
    WHERE s."tenant_id" = l."tenant_id"
      AND s."status" <> 'CANCELLED'
    ORDER BY s."created_at" DESC
    LIMIT 1
  ) sub ON true
  LEFT JOIN LATERAL (
    SELECT h."band" AS band
    FROM customer_health_scores h
    WHERE h."tenant_id" = l."tenant_id"
    ORDER BY h."computed_at" DESC
    LIMIT 1
  ) chs ON true
  WHERE l."partner_id" = p_partner_id
    AND l."consent_granted_at" IS NOT NULL
  ORDER BY l."attributed_at" ASC, l."tenant_id"
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_partner_portal_tenants(uuid) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_partner_portal_tenants(uuid) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_partner_portal_tenants(uuid) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_partner_portal_tenants(uuid) IS 'PHASE-065 (W-270, T-03, D-09): the consent-gated partner portal projection — the attributed tenants'' status ONLY (name/plan/lifecycle stage/health band); the CONSENT JOIN inside the function is the acceptance-#3 floor: without the recorded consent row NO tenant data returns, structurally, and NO business data columns exist in the return shape by construction / إسقاط بوابة الشريك المقيد بالموافقة: حالة المستأجرين المسندين فقط — ربط الموافقة داخل الدالة هو الحد الأدنى المضمون، ولا أعمدة بيانات أعمال في شكل الإرجاع إطلاقًا';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 241)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
