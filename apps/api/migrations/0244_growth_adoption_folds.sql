-- PHASE-065 (W-275 — T-08, dated 2026-12-18) ·
-- migration 0244 · THE GROWTH ADOPTION FOLD (the in-flight addition
-- law's own dated slot — the 0198/0240/0241/0242/0243 precedent
-- verbatim: the W-268 foundation declared FOUR slots 0236–0239; this
-- fold slot is W-275's own addition, ZERO TABLE DELTA — functions
-- only — the chain 243 → 244; the ENTITY_CATALOG stays 504, the
-- Drizzle mirror stays unchanged — a function is not a table; the
-- permissions drift 483 UNCHANGED — no keys; the master plan's D-04
-- platform-aggregate law + the wave ledger's W-275 row):
--
--   §1 erp.growth_feature_adoption_fold(p_from timestamptz,
--     p_to timestamptz) — THE FEATURE-ADOPTION FOLD (D-04): the
--     cross-tenant product-usage fold over usage_events (the 0237
--     append-only telemetry register — the CLOSED event vocabulary's
--     own CHECK, dimension columns only, NO payload column at all —
--     D-11's structural privacy law) rides a SECURITY DEFINER
--     projection, NEVER a policy widening on a tenant table, and
--     GUARDS ITSELF IN-BODY on erp.platform_scope_active() — the
--     function REFUSES to run outside a platform-scope transaction
--     (the 0198/0241/0243 definer-projection guard class).
--
--     THE WINDOW READING (disclosed here, the function's own COMMENT
--     carries it): the HALF-OPEN window [p_from, p_to) over
--     usage_events.occurred_at — the caller binds the from-date's UTC
--     start-of-day as p_from and the to-date's NEXT-day UTC
--     start-of-day as p_to, so the to-day is covered in full (the
--     reporting registry's own `(dateTo + 1)` class — the ai
--     activity-queries' own inclusive-window law; integer-millisecond
--     date arithmetic at the service, never a float). An event
--     occurring AT exactly p_to is EXCLUDED (the strict bound).
--
--     THE GROUPING: per (module, event_key) — the 0237 CHECK's own
--     closed event vocabulary (module.activity · report.run ·
--     entity.created · feature.adopted) on the event-key axis; the
--     NULL module dim renders as its OWN group (the honest absent —
--     the interceptor's frozen route-family map covers the session
--     plane's families; a row without a module dim still counts,
--     never silently dropped). events = the group's row count;
--     active_tenants = the group's DISTINCT tenants.
--
--     THE DOMINANT PLAN DIM (the 0241 dominant-currency class
--     verbatim): plan_key = the most-frequent NON-NULL plan_key dim
--     at occurrence within the group, ties broken by the LOWEST code
--     for a stable pick; a group with NO non-NULL plan dim renders
--     the honest NULL (the W-272 disclosure: the live emit arms omit
--     planKey — the column is nullable by design — the fold renders
--     the honest absent, never a fabricated dim).
--
--     THE OWNERSHIP LAW (the 0240 §1 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — the function is owned by the dedicated
--     BYPASSRLS definer role (erp_definer, NOLOGIN — the 0003 §2.7
--     role), with EXECUTE granted to erp_app ONLY (never PUBLIC),
--     and everything else revoked. The cross-tenant read
--     (usage_events) rides the definer function ONLY (D-04) — the
--     table already carries its SELECT grant to erp_definer (0237 —
--     the forward-grant discipline; this slot adds NO table grant).
--
--     THE OA-06 BUDGET ROWS (the 0243 disclosure class): the fold is
--     a bounded windowed aggregate over the telemetry register —
--     never a per-tenant app loop (D-04's own letter); the windowed
--     scans ride the standing indexes where the planner can use
--     them (ix_usage_events_tenant_key_time serves the per-tenant
--     axes) with the fleet fold's seq-scan window disclosed at the
--     corpus sizes the platform console reads (the EXPLAIN evidence
--     is the foundation spec's standing class — the P6 budget row).
--
--   §2 NO NEW FUNCTION FOR HEALTH (the work order's own letter):
--     the customer-health board reads customer_health_scores through
--     the W-273 store's own board read (listCustomerHealthScores —
--     the platform-scope read under the 0193 platform_scope_only
--     policy, the uq-tenant register's own rows + the tenants name
--     join) — the growth.customer-health contract rides THAT read
--     (ONE path, zero parallel computation); this slot adds NO
--     health function and NO health table contact.
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   065 row claims NONE — لا كتابة خارجها); the advisory register is
--   never an entitlement, never a billing input, never a suspension
--   trigger (D-13).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The platform-guarded feature-adoption fold (D-04 + the disclosed
--    half-open window + the dominant plan dim — the 0241 class).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_feature_adoption_fold(
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (
  "module" text,
  "event_key" text,
  "events" bigint,
  "active_tenants" bigint,
  "plan_key" text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW: the cross-tenant fold REFUSES to
  -- run outside a platform-scope transaction — the definer projection
  -- exists for the platform plane's own folds (the adoption
  -- dashboard), never as an RLS bypass a tenant session could invoke.
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'growth_feature_adoption_fold requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant fold never runs outside a platform-scope transaction / يتطلب طي تبنّي الميزات نطاق المنصة: لا يجري أي تجميع عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH scoped AS (
    SELECT ue.tenant_id AS tenant_id,
           ue.module AS module,
           ue.event_key AS event_key,
           ue.plan_key AS plan_key
    FROM usage_events ue
    WHERE ue.occurred_at >= p_from
      AND ue.occurred_at < p_to
  ),
  grouped AS (
    SELECT s.module AS module,
           s.event_key AS event_key,
           COUNT(*)::bigint AS events,
           COUNT(DISTINCT s.tenant_id)::bigint AS active_tenants
    FROM scoped s
    GROUP BY s.module, s.event_key
  )
  SELECT g.module::text,
         g.event_key::text,
         g.events,
         g.active_tenants,
         dom.plan_key::text
  FROM grouped g
  LEFT JOIN LATERAL (
    -- THE DOMINANT PLAN DIM (the 0241 reading): the most-frequent
    -- NON-NULL plan_key within the (module, event_key) group, ties
    -- broken by the lowest code for a stable pick; a group with no
    -- non-null plan dim renders the honest NULL (the live emit arms
    -- omit planKey — the W-272 disclosure — never a fabricated dim).
    SELECT s.plan_key AS plan_key
    FROM scoped s
    WHERE s.module IS NOT DISTINCT FROM g.module
      AND s.event_key = g.event_key
      AND s.plan_key IS NOT NULL
    GROUP BY s.plan_key
    ORDER BY COUNT(*) DESC, s.plan_key ASC
    LIMIT 1
  ) dom ON true
  ORDER BY g.module NULLS LAST, g.event_key ASC;
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_feature_adoption_fold(timestamptz, timestamptz) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_feature_adoption_fold(timestamptz, timestamptz) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_feature_adoption_fold(timestamptz, timestamptz) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_feature_adoption_fold(timestamptz, timestamptz) IS 'PHASE-065 (W-275, T-08, D-04): the platform-guarded feature-adoption fold over the 0237 usage_events telemetry register (guarded in-body on erp.platform_scope_active — the function refuses outside a platform-scope transaction; never a policy widening). THE WINDOW: half-open [p_from, p_to) over occurred_at — the caller binds the from-date''s UTC start-of-day and the to-date''s NEXT-day UTC start-of-day (the to-day covered in full; an event at exactly p_to excluded). THE GROUPING: per (module, event_key) — the 0237 CHECK''s own closed event vocabulary; the NULL module dim renders as its own group (the honest absent); events = the group''s row count, active_tenants = the distinct tenants. THE DOMINANT PLAN DIM: the most-frequent non-null plan_key within the group, ties by the lowest code (the 0241 class); no non-null dim renders the honest NULL (the live emit arms omit planKey — the W-272 disclosure) / طي تبنّي الميزات على سجل أحداث الاستخدام: نافذة نصف مفتوحة على وقت الحدث، وتجميع لكل وحدة ومفتاح حدث من المفردات المغلقة، والخطة المهيمنة غير الصفرية الأكثر تكراراً وإلا العدم الصادق، مع حراسة نطاق المنصة داخل الدالة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 244)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
